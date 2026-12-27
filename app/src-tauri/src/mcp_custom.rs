//! Eigene Felder für MCP. Nur die App legt Definitionen an oder ändert sie.
//! Für Vorschläge zählen neben der Feld-ID auch Typ, Einheit und der bisherige Wert.
use crate::{
    catalog::{FilterField, Rule},
    custom_fields, Language,
};
use anyhow::{ensure, Context, Result};
use rmcp::schemars::{self, JsonSchema};
use rusqlite::{params, Connection, OptionalExtension, Row, Transaction};
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use std::collections::HashSet;

pub(crate) const HIDDEN: &str = "The user does not share custom fields. Only the user can enable \
    Include custom fields in Crystal journey under Settings > Experiments > AI assistants.";

#[derive(Serialize, Deserialize, PartialEq)]
#[serde(deny_unknown_fields)]
struct Field {
    id: i64,
    name: String,
    kind: String,
    unit: String,
}

fn field(row: &Row) -> rusqlite::Result<Field> {
    Ok(Field {
        id: row.get(0)?,
        name: row.get(1)?,
        kind: row.get(2)?,
        unit: row.get(3)?,
    })
}

fn definition(db: &Connection, id: i64) -> Result<Field> {
    db.prepare_cached("SELECT id,name,kind,unit FROM custom_field WHERE id=?")?
        .query_row([id], field)
        .optional()?
        .context("Unknown custom field id. Check list_custom_fields.")
}

pub(crate) fn list(db: &Connection, limit: usize, offset: usize) -> Result<Value> {
    // Die Einstellungen zählen für den Löschdialog auch Werte im Papierkorb mit.
    let total: i64 = db.query_row("SELECT count(*) FROM custom_field", [], |r| r.get(0))?;
    let fields = db
        .prepare(
            "SELECT f.id,f.name,f.kind,f.unit,
            (SELECT count(*) FROM custom_value v JOIN active_specimen s ON s.id=v.specimen_id
             WHERE v.field_id=f.id)
         FROM custom_field f ORDER BY f.id LIMIT ? OFFSET ?",
        )?
        .query_map(params![limit.clamp(1, 100), offset], |r| {
            let mut item = json!(field(r)?);
            item["specimens"] = json!(r.get::<_, i64>(4)?);
            Ok(item)
        })?
        .collect::<rusqlite::Result<Vec<_>>>()?;
    Ok(json!({"total":total,"offset":offset,"fields":fields}))
}

#[derive(Deserialize, JsonSchema)]
#[serde(deny_unknown_fields)]
#[schemars(inline)]
pub(crate) struct Filter {
    /// Stable id from list_custom_fields.
    field_id: i64,
    /// Case-insensitive substring for text, exact number without unit or YYYY-MM-DD for dates. Empty string matches missing values.
    value: String,
    /// Exclude matches. Use with an empty value for all specimens with a value.
    #[serde(default)]
    exclude: bool,
}

impl Filter {
    pub fn rule(self, db: &Connection) -> Result<Rule> {
        let field = definition(db, self.field_id)?;
        let value = custom_fields::normalize(db, &field.kind, &self.value, Language::En)?;
        Ok(Rule {
            field: FilterField::Custom(self.field_id),
            value,
            exclude: self.exclude,
        })
    }
}

#[derive(Deserialize, JsonSchema)]
#[serde(deny_unknown_fields)]
#[schemars(inline)]
pub(crate) struct Input {
    /// Stable id of an existing definition from list_custom_fields.
    field_id: i64,
    /// String in the field's unit without a suffix, YYYY-MM-DD for dates, or text. An empty string clears just this value.
    value: String,
}

#[derive(Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub(crate) struct Edit {
    field: Field,
    before: String,
    after: String,
}

pub(crate) fn edits(db: &Connection, id: Option<i64>, inputs: Vec<Input>) -> Result<Vec<Edit>> {
    ensure!(
        inputs.len() <= 50,
        "Suggest at most 50 custom fields per specimen."
    );
    let mut seen = HashSet::new();
    let mut edits = Vec::new();
    if inputs.is_empty() {
        return Ok(edits);
    }
    let mut values = id
        .map(|id| custom_fields::values(db, id))
        .transpose()?
        .unwrap_or_default();
    for input in inputs {
        ensure!(seen.insert(input.field_id), "Duplicate custom field id.");
        let field = definition(db, input.field_id)?;
        let before = values.remove(&field.id).unwrap_or_default();
        let after = custom_fields::normalize(db, &field.kind, &input.value, Language::En)
            .with_context(|| format!("Invalid value for custom field {}", field.id))?;
        if before != after {
            edits.push(Edit {
                field,
                before,
                after,
            });
        }
    }
    Ok(edits)
}

/// Auch fremde Dateien validieren. Beim Vergleich immer die aktuelle Angabe zeigen.
pub(crate) fn review(db: &Connection, id: Option<i64>, edits: &mut [Edit]) -> Result<bool> {
    if edits.is_empty() {
        return Ok(false);
    }
    let conflict = "Ein eigenes Feld wurde geändert oder gelöscht.";
    let invalid = "Dieser Vorschlag ist nicht lesbar.";
    ensure!(edits.len() <= 50, invalid);
    let mut seen = HashSet::new();
    let mut values = id
        .map(|id| custom_fields::values(db, id))
        .transpose()?
        .unwrap_or_default();
    let mut stale = false;
    for edit in edits {
        let field = &edit.field;
        ensure!(
            definition(db, field.id).context(conflict)? == *field,
            conflict
        );
        ensure!(
            seen.insert(field.id)
                && edit.before != edit.after
                && custom_fields::normalize(db, &field.kind, &edit.after, Language::De)
                    .context(invalid)?
                    == edit.after,
            invalid
        );
        let today = values.remove(&field.id).unwrap_or_default();
        stale |= today != edit.before;
        edit.before = today;
    }
    Ok(stale)
}

pub(crate) fn save(tx: &Transaction, id: i64, edits: Vec<Edit>, lang: Language) -> Result<()> {
    let changes = edits
        .into_iter()
        .map(|edit| (edit.field.id.to_string(), edit.after))
        .collect();
    custom_fields::save_values(tx, id, &changes, lang)
}
