//! Vorschläge eines KI-Assistenten, je Stufe eine Datei neben der Datenbank. Der MCP-Prozess legt
//! sie nur ab. In die Sammlung schreibt erst die App, wenn der Nutzer sie übernimmt.
use crate::{
    catalog::{self, Fields},
    files, Language,
};
use anyhow::{ensure, Context, Result};
use rusqlite::Connection;
use serde::{Deserialize, Serialize};
use serde_json::{json, Map, Value};
use std::{
    fs::{self, File},
    io::{ErrorKind, Read, Write},
    path::{Path, PathBuf},
    sync::atomic::{AtomicUsize, Ordering},
};
use tempfile::NamedTempFile;

const INBOX: &str = "KI-Eingang";
/// Jeder Vorschlag wird von Hand geprüft, mehr offene helfen niemandem.
pub(crate) const MOST: usize = 500;

#[derive(Serialize, Deserialize)]
pub(crate) struct Proposal {
    /// Fehlt bei einer neuen Stufe.
    pub id: Option<i64>,
    /// Stand der Stufe beim Vorschlagen.
    pub before: Fields,
    pub after: Fields,
}

impl Proposal {
    /// Nur die vorgeschlagenen Angaben. Alle anderen bleiben beim Übernehmen, wie sie dann sind.
    pub fn changes(&self) -> Map<String, Value> {
        let before = json!(self.before);
        let mut changes = json!(self.after).as_object().cloned().unwrap_or_default();
        changes.retain(|name, value| before[name.as_str()] != *value);
        changes
    }

    /// Gilt beim Ablegen und beim Lesen. Die Meldungen sieht nur der Assistent.
    pub fn check(&self) -> Result<()> {
        catalog::check(&self.after, Language::En)?;
        // Das lehnt auch das Speichern ab. Erst dort bräche es „Alle übernehmen“ mittendrin ab.
        ensure!(
            self.before.currency == self.after.currency,
            "The currency cannot be changed."
        );
        for (name, value) in self.changes() {
            let text = value.as_str().unwrap_or_default();
            ensure!(
                text.chars().count() <= 2000,
                "A text is longer than 2000 characters."
            );
            // Nur die Ausprägung hat im Editor mehrere Zeilen.
            ensure!(
                !text
                    .chars()
                    .any(|c| c.is_control() && !(c == '\n' && name == "form")),
                "A text contains a line break or another control character."
            );
        }
        Ok(())
    }
}

/// Ein Vorschlag auf dem heutigen Stand der Sammlung.
#[derive(Serialize)]
struct Review {
    name: String,
    id: Option<i64>,
    before: Fields,
    after: Fields,
    /// Die Stufe, die eine vorgeschlagene Nummer schon trägt.
    duplicate: Option<String>,
    /// Die Stufe ist nicht mehr so, wie der Assistent sie gesehen hat.
    stale: bool,
}

fn path(folder: &Path, name: &str) -> PathBuf {
    folder.join(INBOX).join(format!("{name}.json"))
}

/// Die offenen Vorschläge, der älteste zuerst.
pub(crate) fn waiting(folder: &Path) -> Result<Vec<String>> {
    let entries = match fs::read_dir(folder.join(INBOX)) {
        Err(error) if error.kind() == ErrorKind::NotFound => return Ok(vec![]),
        entries => entries?,
    };
    let mut names: Vec<_> = entries
        .filter_map(|entry| {
            Some(
                entry
                    .ok()?
                    .file_name()
                    .to_str()?
                    .strip_suffix(".json")?
                    .into(),
            )
        })
        .filter(|name: &String| name.bytes().all(|b| b.is_ascii_digit() || b == b'-'))
        .collect();
    names.sort_unstable();
    Ok(names)
}

/// Legt alle Vorschläge eines Aufrufs ab oder keinen. Sichtbar werden sie erst vollständig geschrieben.
pub(crate) fn submit(folder: &Path, proposals: &[Proposal]) -> Result<()> {
    fs::create_dir_all(folder.join(INBOX))?;
    let written = proposals
        .iter()
        .map(|proposal| {
            let mut file = NamedTempFile::new_in(folder.join(INBOX))?;
            file.write_all(&serde_json::to_vec(proposal)?)?;
            Ok(file)
        })
        .collect::<Result<Vec<_>>>()?;
    // Zählt über alle Aufrufe weiter. Zwei in derselben Millisekunde dürfen sich nicht überschreiben.
    static COUNT: AtomicUsize = AtomicUsize::new(0);
    let (stamp, process) = (files::stamp(), std::process::id());
    for file in written {
        let n = COUNT.fetch_add(1, Ordering::Relaxed);
        file.persist(path(folder, &format!("{stamp}-{process}-{n:04}")))?;
    }
    Ok(())
}

/// Heutige Angaben einer Stufe, für eine neue Stufe leere.
pub(crate) fn current(db: &Connection, id: Option<i64>) -> Result<Fields> {
    let Some(id) = id else {
        return Ok(Fields {
            currency: "EUR".into(),
            ..Default::default()
        });
    };
    let mut detail = catalog::detail(db, id)?;
    Ok(serde_json::from_value(detail["fields"].take())?)
}

fn read(folder: &Path, name: &str) -> Result<Proposal> {
    // Eigene Dateien sind viel kleiner. Eine fremde darf den Speicher nicht füllen.
    let file = File::open(path(folder, name))?.take(1 << 20);
    let proposal: Proposal = serde_json::from_reader(std::io::BufReader::new(file))?;
    proposal.check()?;
    Ok(proposal)
}

fn review(db: &Connection, folder: &Path, name: &str) -> Result<Review> {
    let proposal = read(folder, name).context("Dieser Vorschlag ist nicht lesbar.")?;
    let before =
        current(db, proposal.id).context("Diese Stufe ist nicht mehr in deiner Sammlung.")?;
    let (seen, today, changes) = (json!(proposal.before), json!(before), proposal.changes());
    // Nummer und Mineral zählen immer. Nach einer Wiederherstellung kann dieselbe ID eine andere
    // Stufe meinen.
    let stale = ["code", "mineral"]
        .into_iter()
        .chain(changes.keys().map(String::as_str))
        .any(|field| seen[field] != today[field]);
    let mut after = today;
    for (field, value) in changes {
        after[field] = value;
    }
    let after: Fields = serde_json::from_value(after)?;
    catalog::check(&after, Language::De)?;
    let duplicate = if after.code.eq_ignore_ascii_case(&before.code) {
        None
    } else {
        catalog::duplicate(db, &after.code, proposal.id)?
    };
    Ok(Review {
        name: name.into(),
        id: proposal.id,
        before,
        after,
        duplicate,
        stale,
    })
}

pub(crate) fn list(db: &Connection, folder: &Path) -> Result<Vec<Value>> {
    Ok(waiting(folder)?
        .iter()
        .map(|name| match review(db, folder, name) {
            Ok(review) => json!(review),
            Err(error) => json!({"name": name, "error": error.to_string()}),
        })
        .collect())
}

/// Übernimmt nur die angezeigten Vorschläge. Was inzwischen fehlt, ist schon erledigt, etwa nach
/// einem Doppelklick. Ohne Bestätigung bleiben doppelte Nummern und geänderte Stufen offen.
pub(crate) fn accept(
    db: &mut Connection,
    folder: &Path,
    names: &[String],
    confirmed: bool,
) -> Result<Value> {
    let (mut accepted, mut left) = (0, 0);
    for name in waiting(folder)?.iter().filter(|name| names.contains(name)) {
        match review(db, folder, name) {
            Ok(review) if confirmed || !(review.stale || review.duplicate.is_some()) => {
                catalog::save(db, review.id, review.after, confirmed, &[])?;
                fs::remove_file(path(folder, name))?;
                accepted += 1;
            }
            _ => left += 1,
        }
    }
    Ok(json!({"accepted": accepted, "left": left}))
}

pub(crate) fn discard(folder: &Path, names: &[String]) -> Result<()> {
    for name in waiting(folder)?.iter().filter(|name| names.contains(name)) {
        fs::remove_file(path(folder, name))?;
    }
    Ok(())
}
