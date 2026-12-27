//! Eine Datei pro Stufen- oder Fundortvorschlag, Etikettendesign oder Druckauftrag.
//! Der MCP-Prozess legt sie nur ab. In die Sammlung schreibt erst die App.
use crate::{
    catalog::{self, Fields},
    files, mcp_custom,
    mcp_labels::{self, Job, Layout},
    mcp_localities, Language,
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

pub(crate) const INBOX: &str = "KI-Eingang";
/// Jeder Vorschlag wird von Hand geprüft, mehr offene helfen niemandem.
pub(crate) const MOST: usize = 500;

#[derive(Serialize, Deserialize)]
pub(crate) struct Proposal {
    /// Erst ab Schema 9 bleiben IDs auch nach dem endgültigen Löschen eindeutig.
    #[serde(default)]
    pub schema: i64,
    /// Fehlt bei einer neuen Stufe.
    pub id: Option<i64>,
    /// Stand der Stufe beim Vorschlagen.
    pub before: Fields,
    pub after: Fields,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub custom: Vec<mcp_custom::Edit>,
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
    #[serde(skip_serializing_if = "Vec::is_empty")]
    custom: Vec<mcp_custom::Edit>,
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
            let entry = entry.ok()?;
            if !entry.file_type().ok()?.is_file() {
                return None;
            }
            Some(entry.file_name().to_str()?.strip_suffix(".json")?.into())
        })
        .filter(|name: &String| name.bytes().all(|b| b.is_ascii_digit() || b == b'-'))
        .collect();
    names.sort_unstable();
    Ok(names)
}

/// Legt alle Vorschläge eines Aufrufs ab oder keinen. Sichtbar werden sie erst vollständig geschrieben.
pub(crate) fn submit(folder: &Path, proposals: &[impl Serialize]) -> Result<Vec<String>> {
    fs::create_dir_all(folder.join(INBOX))?;
    let written = proposals
        .iter()
        .map(|proposal| {
            let mut file = NamedTempFile::new_in(folder.join(INBOX))?;
            let bytes = serde_json::to_vec(proposal)?;
            ensure!(bytes.len() <= 1 << 20, "Proposal too large.");
            file.write_all(&bytes)?;
            Ok(file)
        })
        .collect::<Result<Vec<_>>>()?;
    // Zählt über alle Aufrufe weiter. Zwei in derselben Millisekunde dürfen sich nicht überschreiben.
    static COUNT: AtomicUsize = AtomicUsize::new(0);
    let (stamp, process) = (files::stamp(), std::process::id());
    let mut names = Vec::new();
    for file in written {
        let n = COUNT.fetch_add(1, Ordering::Relaxed);
        let name = format!("{stamp}-{process}-{n:04}");
        file.persist_noclobber(path(folder, &name))?;
        names.push(name);
    }
    Ok(names)
}

/// Heutige Angaben einer Stufe, für eine neue Stufe leere.
pub(crate) fn current(db: &Connection, id: Option<i64>) -> Result<Fields> {
    let Some(id) = id else {
        return Ok(Fields {
            currency: "EUR".into(),
            ..Default::default()
        });
    };
    let mut detail = catalog::standard_detail(db, id)?;
    Ok(serde_json::from_value(detail["fields"].take())?)
}

// Das bisherige Dateiformat für Stufen bleibt lesbar.
#[derive(Deserialize)]
#[serde(untagged)]
enum Entry {
    Locality {
        locality: Box<mcp_localities::Proposal>,
    },
    Design {
        design: Layout,
    },
    Print {
        print: Job,
    },
    Specimen(Box<Proposal>),
}

fn read(folder: &Path, name: &str) -> Result<Entry> {
    // Eigene Dateien sind viel kleiner. Eine fremde darf den Speicher nicht füllen.
    let file = path(folder, name);
    let meta = fs::symlink_metadata(&file)?;
    ensure!(
        meta.is_file() && meta.len() <= 1 << 20,
        "Invalid suggestion file."
    );
    let file = File::open(file)?.take(1 << 20);
    let entry = serde_json::from_reader(std::io::BufReader::new(file))?;
    match &entry {
        Entry::Specimen(p) => p.check()?,
        Entry::Locality { locality } => locality.check()?,
        Entry::Design { design } => design.check()?,
        Entry::Print { print } => print.check()?,
    }
    Ok(entry)
}

pub(crate) fn design(folder: &Path, name: &str) -> Result<Layout> {
    if name.len() <= 80 && name.bytes().all(|b| b.is_ascii_digit() || b == b'-') {
        if let Ok(Entry::Design { design }) = read(folder, name) {
            return Ok(design);
        }
    }
    anyhow::bail!(
        "Unknown design ID. Use a pending design from prepare_design or a built-in preset."
    )
}

fn review(db: &Connection, name: &str, mut proposal: Proposal) -> Result<Review> {
    ensure!(
        proposal.id.is_none() || proposal.schema >= 9,
        "Dieser ältere Vorschlag lässt sich keiner Stufe sicher zuordnen. Bitte den Assistenten um einen neuen Vorschlag."
    );
    let before =
        current(db, proposal.id).context("Diese Stufe ist nicht mehr in deiner Sammlung.")?;
    let (seen, today, changes) = (json!(proposal.before), json!(before), proposal.changes());
    // Nummer und Mineral zählen auch dann, wenn nur eigene Felder vorgeschlagen wurden.
    let custom_stale = mcp_custom::review(db, proposal.id, &mut proposal.custom)?;
    let stale = custom_stale
        || ["code", "mineral"]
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
        custom: proposal.custom,
        duplicate,
        stale,
    })
}

fn item(db: &Connection, folder: &Path, name: &str) -> Result<Value> {
    Ok(
        match read(folder, name).context("Dieser Vorschlag ist nicht lesbar.")? {
            Entry::Specimen(p) => json!(review(db, name, *p)?),
            Entry::Locality { locality } => json!({"name": name, "locality": locality.review(db)?}),
            Entry::Design { design } => json!({"name": name, "design": design}),
            Entry::Print { print } => json!({"name": name, "print": print}),
        },
    )
}

pub(crate) fn list(db: &Connection, folder: &Path) -> Result<Vec<Value>> {
    Ok(waiting(folder)?
        .iter()
        .map(|name| {
            item(db, folder, name)
                .unwrap_or_else(|error| json!({"name": name, "error": error.to_string()}))
        })
        .collect())
}

fn apply_specimen(
    db: &mut Connection,
    name: &str,
    proposal: Proposal,
    confirmed: bool,
    lang: Language,
) -> Result<bool> {
    let tx = db.transaction()?;
    let only_custom = !proposal.custom.is_empty() && proposal.changes().is_empty();
    let Ok(review) = review(&tx, name, proposal) else {
        return Ok(false);
    };
    if (review.stale && (!confirmed || !review.custom.is_empty()))
        || (!confirmed && review.duplicate.is_some())
    {
        return Ok(false);
    }
    let id = match review.id {
        Some(id) if only_custom => id,
        _ => catalog::save_in(&tx, review.id, review.after, confirmed)?,
    };
    mcp_custom::save(&tx, id, review.custom, lang)?;
    tx.commit()?;
    Ok(true)
}

/// Übernimmt nur die angezeigten Vorschläge. Was inzwischen fehlt, ist schon erledigt, etwa nach
/// einem Doppelklick. Ohne Bestätigung bleiben doppelte Nummern und geänderte Stufen offen.
pub(crate) fn accept(
    db: &mut Connection,
    folder: &Path,
    names: &[String],
    confirmed: bool,
    lang: Language,
) -> Result<Value> {
    let (mut accepted, mut left) = (0, 0);
    for name in waiting(folder)?.iter().filter(|name| names.contains(name)) {
        let Ok(entry) = read(folder, name) else {
            left += 1;
            continue;
        };
        let single = confirmed && names.len() == 1;
        if matches!(&entry, Entry::Print { .. })
            || (!single && !matches!(&entry, Entry::Specimen(_)))
        {
            left += 1;
            continue;
        }
        // Erst aus dem Eingang nehmen, dann speichern. Bliebe die Datei nach dem Speichern liegen,
        // legte ein zweiter Versuch die Stufe doppelt an.
        // ponytail: Ein Absturz zwischen beiden Schritten verliert den Vorschlag. Sonst die
        // übernommenen Namen in derselben Transaktion wie die Stufe festhalten.
        let (file, taken) = (
            path(folder, name),
            path(folder, name).with_extension("done"),
        );
        fs::rename(&file, &taken)?;
        let saved = match entry {
            Entry::Specimen(p) => apply_specimen(db, name, *p, confirmed, lang),
            Entry::Design { design } => mcp_labels::save(db, design, lang).map(|_| true),
            Entry::Locality { locality } => locality.apply(db),
            Entry::Print { .. } => unreachable!(),
        };
        if !matches!(saved, Ok(true)) {
            fs::rename(&taken, &file)?;
            saved?;
            left += 1;
            continue;
        }
        let _ = fs::remove_file(taken);
        accepted += 1;
    }
    Ok(json!({"accepted": accepted, "left": left}))
}

pub(crate) fn discard(folder: &Path, names: &[String]) -> Result<()> {
    for name in waiting(folder)?.iter().filter(|name| names.contains(name)) {
        fs::remove_file(path(folder, name))?;
    }
    Ok(())
}
