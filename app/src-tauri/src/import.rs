use crate::catalog::{write, Fields};
use anyhow::{ensure, Context, Result};
use regex::Regex;
use rusqlite::Connection;
use serde::{Deserialize, Serialize};
use std::path::Path;
use std::sync::LazyLock;

#[derive(Serialize, Deserialize)]
struct Legacy {
    #[serde(rename = "A_Code")]
    code: String,
    #[serde(rename = "Name")]
    name: String,
    #[serde(rename = "Fundort")]
    place: String,
    #[serde(rename = "Ausbildung")]
    form: String,
    #[serde(rename = "Paragenese")]
    companions: String,
    #[serde(rename = "Funddatum")]
    found: String,
    #[serde(rename = "Kaufdatum")]
    bought: String,
    #[serde(rename = "Tauschdatum")]
    traded: String,
    #[serde(rename = "Kauf_Tauschpreis")]
    price: String,
    #[serde(rename = "Wert_DM")]
    value: String,
    #[serde(rename = "Fotolink1")]
    photo1: String,
    #[serde(rename = "Fotolink2")]
    photo2: String,
    #[serde(flatten)]
    extra: serde_json::Map<String, serde_json::Value>,
}

pub fn cents(s: &str) -> Option<i64> {
    let s = s.trim().replace(',', ".");
    let (a, b) = s.split_once('.').unwrap_or((&s, ""));
    if !a.bytes().chain(b.bytes()).all(|x| x.is_ascii_digit()) || b.len() > 2 {
        return None;
    }
    a.parse::<i64>()
        .ok()?
        .checked_mul(100)?
        .checked_add(format!("{b:0<2}").parse::<i64>().ok()?)
}

impl Legacy {
    fn fields(&self) -> Fields {
        static YEAR: LazyLock<Regex> =
            LazyLock::new(|| Regex::new(r"\b(?:19|20)[0-9]{2}\b").unwrap());
        let k = self.bought.trim();
        let t = self.traded.trim();
        let lower = k.to_lowercase();
        let (kind, source) = if lower.starts_with("fund") || lower.starts_with("eigenf") {
            ("Eigenfund", k)
        } else if !k.is_empty() {
            ("Kauf", k)
        } else if !t.is_empty() {
            ("Tausch", t)
        } else if YEAR.is_match(&self.found) {
            ("Eigenfund", self.found.trim())
        } else {
            ("", "")
        };
        let year = YEAR.find(source).map(|m| m.as_str()).unwrap_or("");
        let source = if kind == "Eigenfund" {
            String::new()
        } else {
            // Remove an isolated year, keeping parentheses around other source details.
            YEAR.replace(source, "")
                .replace("()", "")
                .trim_matches([' ', ','])
                .to_owned()
        };
        Fields {
            code: self.code.trim().into(),
            mineral: self.name.trim().into(),
            place: self.place.trim().into(),
            form: self.form.trim().into(),
            companions: self.companions.trim().into(),
            kind: kind.into(),
            source,
            year: year.into(),
            price: self.price.trim().into(),
            cents: cents(&self.value),
            currency: "DM".into(),
        }
    }
}

pub fn import(db: &mut Connection, path: &Path) -> Result<usize> {
    let data = std::fs::read(path)?;
    let records: Vec<Legacy> = serde_json::from_slice(
        data.strip_prefix(&[0xef, 0xbb, 0xbf]).unwrap_or(&data),
    )
    .context("Erwartet wird die JSON-Datei der Mineraliensammlung mit den zwölf Originalfeldern")?;
    ensure!(!records.is_empty(), "Die Datei enthält keine Stufen.");
    let tx = db.transaction()?;
    ensure!(
        !tx.query_row("SELECT EXISTS(SELECT 1 FROM specimen)", [], |r| r
            .get::<_, bool>(0))?,
        "Ein Erstimport ist nur in eine leere Sammlung möglich."
    );
    for r in &records {
        let photo = !r.photo1.trim().is_empty() || !r.photo2.trim().is_empty();
        write(
            &tx,
            None,
            &r.fields(),
            photo,
            Some(serde_json::to_string(r)?),
        )?;
    }
    tx.commit()?;
    Ok(records.len())
}
