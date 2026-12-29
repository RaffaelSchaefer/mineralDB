//! Kenndaten gehören zur Sammlung. Die mitgelieferten Werte und die Auflösung von
//! Namen und Synonymen bleiben im Katalog der Oberfläche.
use crate::Language;
use anyhow::{ensure, Context, Result};
use regex::Regex;
use rusqlite::{params, Connection};
use serde::{Deserialize, Serialize};
use std::{collections::BTreeMap, sync::LazyLock};

#[derive(Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Edit {
    name: String,
    values: BTreeMap<String, String>,
    note: String,
}

fn text(s: &str, max: usize) -> bool {
    !s.is_empty() && s.trim() == s && s.chars().count() <= max && !s.chars().any(char::is_control)
}

fn valid_key(key: &str) -> bool {
    static ID: LazyLock<Regex> = LazyLock::new(|| Regex::new(r"\AQ[1-9][0-9]{0,18}\z").unwrap());
    ID.is_match(key) || key.strip_prefix("name:").is_some_and(|s| text(s, 32767))
}

fn range(value: &str, mohs: bool) -> bool {
    static FORMAT: LazyLock<Regex> =
        LazyLock::new(|| Regex::new(r"\A[0-9]+(,[0-9]+)?(–[0-9]+(,[0-9]+)?)?\z").unwrap());
    if value.chars().count() > 100 || !FORMAT.is_match(value) {
        return false;
    }
    let (a, b) = value.split_once('–').unwrap_or((value, value));
    let parse = |s: &str| s.replace(',', ".").parse::<f64>().unwrap_or(f64::NAN);
    let (min, max) = (parse(a), parse(b));
    min > 0. && min <= max && max.is_finite() && (!mohs || (min >= 1. && max <= 10.))
}

impl Edit {
    fn check(&self, key: &str, lang: Language) -> Result<()> {
        ensure!(
            valid_key(key) && text(&self.name, 32767),
            lang.t("Ungültige Mineralbezeichnung.", "Invalid mineral name.")
        );
        ensure!(
            self.note.chars().count() <= 1000 && !self.note.chars().any(char::is_control),
            lang.t(
                "Quelle oder Anmerkung darf höchstens 1.000 Zeichen enthalten.",
                "The source or note can contain up to 1,000 characters."
            )
        );
        for (field, value) in &self.values {
            let valid = match field.as_str() {
                "formula" => text(value, 512),
                "system" => matches!(
                    value.as_str(),
                    "kubisch"
                        | "tetragonal"
                        | "orthorhombisch"
                        | "trigonal"
                        | "hexagonal"
                        | "monoklin"
                        | "triklin"
                        | "amorph"
                ),
                "mohs" | "density" => range(value, field == "mohs"),
                "lapis" | "strunz" | "dana" => text(value, 100),
                _ => false,
            };
            ensure!(
                valid,
                lang.t(
                    "Bitte die eingegebenen Kenndaten prüfen.",
                    "Check the mineral properties you entered."
                )
            );
        }
        Ok(())
    }
}

pub(crate) fn list(db: &Connection, lang: Language) -> Result<BTreeMap<String, Edit>> {
    let mut stmt = db.prepare("SELECT key, edit FROM mineral_edit")?;
    let mut rows = stmt.query([])?;
    let mut edits = BTreeMap::new();
    let invalid = lang.t(
        "Die gespeicherten Kenndaten sind ungültig.",
        "The saved mineral properties are invalid.",
    );
    while let Some(row) = rows.next()? {
        let key = row.get::<_, String>(0)?;
        let edit: Edit = serde_json::from_str(row.get_ref(1)?.as_str()?).context(invalid)?;
        ensure!(!edit.values.is_empty(), invalid);
        edit.check(&key, lang)?;
        edits.insert(key, edit);
    }
    Ok(edits)
}

pub(crate) fn save(
    db: &Connection,
    key: &str,
    from_key: Option<&str>,
    edit: Edit,
    lang: Language,
) -> Result<()> {
    edit.check(key, lang)?;
    if let Some(from) = from_key {
        // Nur eine bestätigte Zuordnung. Das einzelne UPDATE ist atomar und
        // belässt bei einer belegten Ziel-ID beide bisherigen Einträge.
        ensure!(
            from.starts_with("name:") && valid_key(from) && key.starts_with('Q')
                && !edit.values.is_empty()
                && db.execute(
                    "UPDATE OR IGNORE mineral_edit SET key=?,edit=? WHERE key=?",
                    params![key, serde_json::to_string(&edit)?, from],
                )? == 1,
            lang.t(
                "Die Zuordnung hat sich geändert oder für diese Art gibt es bereits eigene Angaben.",
                "The assignment has changed or this species already has custom properties."
            )
        );
    } else if edit.values.is_empty() {
        db.execute("DELETE FROM mineral_edit WHERE key=?", [key])?;
    } else {
        db.execute(
            "INSERT INTO mineral_edit(key,edit) VALUES(?,?)
             ON CONFLICT(key) DO UPDATE SET edit=excluded.edit",
            params![key, serde_json::to_string(&edit)?],
        )?;
    }
    Ok(())
}
