//! Eigene Felder gehören zur Sammlung. Auch Werte im Papierkorb zählen
//! beim Ändern und Löschen mit, damit Wiederherstellen verlustfrei bleibt.
use crate::{catalog, Language};
use anyhow::{ensure, Context, Result};
use rusqlite::{params, Connection, OptionalExtension, Transaction};
use serde::{Deserialize, Serialize};
use std::collections::BTreeMap;

#[derive(Serialize)]
pub(crate) struct Field {
    pub id: i64,
    pub name: String,
    pub kind: String,
    pub unit: String,
    visible: bool,
    count: i64,
}

pub(crate) fn fields(db: &Connection) -> rusqlite::Result<Vec<Field>> {
    let mut stmt = db.prepare(
        "SELECT id, name, kind, unit, visible,
             (SELECT count(*) FROM custom_value WHERE field_id=f.id)
         FROM custom_field f ORDER BY id",
    )?;
    let fields = stmt.query_map([], |r| {
        Ok(Field {
            id: r.get(0)?,
            name: r.get(1)?,
            kind: r.get(2)?,
            unit: r.get(3)?,
            visible: r.get(4)?,
            count: r.get(5)?,
        })
    })?;
    fields.collect()
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Definition {
    id: Option<i64>,
    name: String,
    kind: String,
    #[serde(default)]
    unit: String,
    #[serde(default)]
    confirm_unit: bool,
}

fn stale(lang: Language) -> &'static str {
    lang.t(
        "Das Feld hat sich geändert. Bitte öffne die Ansicht erneut.",
        "The field has changed. Please reopen this view.",
    )
}

// Vor dem Löschen ermitteln, damit nur die betroffenen Stufen neu indiziert werden.
fn affected(tx: &Transaction, field: i64) -> rusqlite::Result<Vec<i64>> {
    let mut stmt = tx.prepare("SELECT specimen_id FROM custom_value WHERE field_id=?")?;
    let ids = stmt.query_map([field], |row| row.get(0))?;
    ids.collect()
}

pub(crate) fn save(db: &mut Connection, field: Definition, lang: Language) -> Result<i64> {
    let name = field.name.trim();
    let unit = field.unit.trim();
    let kind = field.kind.as_str();
    ensure!(
        (1..=100).contains(&name.chars().count()) && !name.chars().any(char::is_control),
        lang.t(
            "Bitte einen Feldnamen mit 1 bis 100 Zeichen eingeben.",
            "Enter a field name with 1 to 100 characters."
        )
    );
    ensure!(
        matches!(kind, "number" | "text" | "multiline" | "date"),
        lang.t("Unbekannter Feldtyp.", "Unknown field type.")
    );
    ensure!(
        unit.is_empty()
            || (kind == "number"
                && unit.chars().count() <= 30
                && !unit.chars().any(char::is_control)),
        lang.t(
            "Nur Zahlen können eine Einheit mit bis zu 30 Zeichen haben.",
            "Only numbers can have a unit of up to 30 characters."
        )
    );
    let tx = db.transaction()?;
    let all = fields(&tx)?;
    let folded = name.to_lowercase();
    ensure!(
        !all.iter()
            .any(|f| Some(f.id) != field.id && f.name.to_lowercase() == folded),
        lang.t(
            "Es gibt bereits ein eigenes Feld mit diesem Namen.",
            "A custom field with this name already exists."
        )
    );
    let id = if let Some(id) = field.id {
        let old = all.iter().find(|f| f.id == id).context(stale(lang))?;
        ensure!(
            old.count == 0 || old.kind == kind,
            lang.t(
                "Der Feldtyp kann nur bei leeren Feldern geändert werden.",
                "The type can only be changed if the field is empty."
            )
        );
        let changed_unit = old.count > 0 && old.unit != unit;
        ensure!(
            !changed_unit || field.confirm_unit,
            lang.t(
                "Bitte die neue Einheit bestätigen. Vorhandene Zahlen werden nicht umgerechnet.",
                "Confirm the new unit. Existing numbers will not be converted."
            )
        );
        tx.execute(
            "UPDATE custom_field SET name=?, kind=?, unit=? WHERE id=?",
            params![name, kind, unit, id],
        )?;
        if changed_unit {
            for specimen in affected(&tx, id)? {
                catalog::index_custom(&tx, specimen)?;
            }
        }
        id
    } else {
        tx.query_row(
            "INSERT INTO custom_field(name, kind, unit) VALUES(?,?,?) RETURNING id",
            params![name, kind, unit],
            |r| r.get(0),
        )?
    };
    tx.commit()?;
    Ok(id)
}

pub(crate) fn delete(db: &mut Connection, id: i64, count: i64, lang: Language) -> Result<()> {
    let tx = db.transaction()?;
    // Die im Dialog bestätigte Zahl muss auch beim Löschen noch stimmen.
    let specimens = affected(&tx, id)?;
    ensure!(
        specimens.len() as i64 == count
            && tx.execute("DELETE FROM custom_field WHERE id=?", [id])? == 1,
        stale(lang)
    );
    for specimen in specimens {
        catalog::index_custom(&tx, specimen)?;
    }
    tx.commit()?;
    Ok(())
}

pub(crate) fn set_columns(db: &mut Connection, ids: &[i64], lang: Language) -> Result<()> {
    let tx = db.transaction()?;
    let ids = serde_json::to_string(ids)?;
    ensure!(
        !tx.prepare("SELECT value FROM json_each(?) EXCEPT SELECT id FROM custom_field")?
            .exists([&ids])?,
        stale(lang)
    );
    tx.execute(
        "UPDATE custom_field SET visible = id IN (SELECT value FROM json_each(?))",
        [ids],
    )?;
    tx.commit()?;
    Ok(())
}

pub(crate) fn values(db: &Connection, id: i64) -> rusqlite::Result<BTreeMap<i64, String>> {
    let mut stmt =
        db.prepare_cached("SELECT field_id, value FROM custom_value WHERE specimen_id=?")?;
    let rows = stmt.query_map([id], |r| Ok((r.get(0)?, r.get(1)?)))?;
    rows.collect()
}

// Ohne Gleitkomma-Rundung normalisieren. Excel speichert 15 signifikante Stellen.
pub(crate) fn decimal(input: &str) -> Option<String> {
    let input = input.trim();
    let unsigned = input.strip_prefix(['+', '-']).unwrap_or(input);
    let (whole, fraction) = match unsigned.split_once([',', '.']) {
        Some((_, "")) => return None,
        Some(pair) => pair,
        None => (unsigned, ""),
    };
    if unsigned.is_empty()
        || !whole
            .bytes()
            .chain(fraction.bytes())
            .all(|b| b.is_ascii_digit())
    {
        return None;
    }
    let whole = whole.trim_start_matches('0');
    let fraction = fraction.trim_end_matches('0');
    if fraction.len() > 15 || whole.len() + fraction.len() > 15 {
        return None;
    }
    if whole.is_empty() && fraction.is_empty() {
        return Some("0".into());
    }
    let mut number = String::new();
    if input.starts_with('-') {
        number.push('-');
    }
    number.push_str(if whole.is_empty() { "0" } else { whole });
    if !fraction.is_empty() {
        number.push('.');
        number.push_str(fraction);
    }
    Some(number)
}

pub(crate) fn normalize(
    db: &Connection,
    kind: &str,
    input: &str,
    lang: Language,
) -> Result<String> {
    let value = input.trim();
    if value.is_empty() {
        return Ok(String::new());
    }
    if kind == "number" {
        return decimal(value).context(lang.t(
            "Bitte eine Zahl mit höchstens 15 Stellen und ohne Tausendertrennzeichen eingeben.",
            "Enter a number with up to 15 digits and no thousands separators.",
        ));
    }
    if kind == "date" {
        // Das erzwungene Neuberechnen korrigiert z. B. den 31. April zum 1. Mai.
        let valid: bool = db.query_row(
            "SELECT ?1 >= '0001-01-01' AND date(?1, '+0 days') IS ?1",
            [value],
            |r| r.get(0),
        )?;
        ensure!(
            valid,
            lang.t("Bitte ein gültiges Datum eingeben.", "Enter a valid date.")
        );
    }
    ensure!(
        value.chars().count() <= 32_767 && !value.contains(['\0', '\u{1f}'])
        && (kind == "multiline" || !value.contains(['\n', '\r'])),
        lang.t(
            "Bitte höchstens 32.767 Zeichen und nur bei mehrzeiligem Text Zeilenumbrüche verwenden.",
            "Use up to 32,767 characters and only use line breaks in multiline text."
        )
    );
    Ok(value.into())
}

/// Nur mitgesendete Felder ändern. Ein leerer Wert löscht genau diese Zuordnung.
pub(crate) fn save_values(
    tx: &Transaction,
    id: i64,
    changes: &BTreeMap<String, String>,
    lang: Language,
) -> Result<()> {
    if changes.is_empty() {
        return Ok(());
    }
    let mut field = tx.prepare_cached("SELECT name, kind FROM custom_field WHERE id=?")?;
    let mut remove =
        tx.prepare_cached("DELETE FROM custom_value WHERE specimen_id=? AND field_id=?")?;
    let mut set = tx.prepare_cached(
        "INSERT INTO custom_value(specimen_id, field_id, value) VALUES(?,?,?)
         ON CONFLICT(specimen_id, field_id) DO UPDATE SET value=excluded.value",
    )?;
    for (key, input) in changes {
        let field_id: i64 = key.parse().context(stale(lang))?;
        let (name, kind): (String, String) = field
            .query_row([field_id], |r| Ok((r.get(0)?, r.get(1)?)))
            .optional()?
            .context(stale(lang))?;
        let value = normalize(tx, &kind, input, lang).context(name)?;
        if value.is_empty() {
            remove.execute([id, field_id])?;
        } else {
            set.execute(params![id, field_id, value])?;
        }
    }
    catalog::index_custom(tx, id)?;
    Ok(())
}
