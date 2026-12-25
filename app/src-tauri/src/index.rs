//! Fotoindex: verknüpft die Bilder eines Ordners über ihren Dateinamen mit den Stufen.
use aho_corasick::AhoCorasick;
use anyhow::{ensure, Result};
use rusqlite::{params, Connection};
use serde::Serialize;
use std::borrow::Cow;
use std::collections::{HashMap, HashSet};
use std::path::{Path, PathBuf};

/// Ergebnis eines Laufs. Die ersten fünf Zahlen zählen Fotos nach der Regel, die entschieden hat.
#[derive(Serialize, Default, Debug, PartialEq)]
pub struct Indexed {
    /// Der Dateiname steht im alten Fotoverweis der Stufe.
    pub link: usize,
    /// Der Dateiname beginnt mit der Nummer genau einer Stufe.
    pub code: usize,
    /// Die Nummer ist mehrfach vergeben, der Rest des Dateinamens passt nur zu einer Stufe.
    pub words: usize,
    /// Die Nummer ist mehrfach vergeben und keine Stufe passt besser.
    pub ambiguous: usize,
    /// Keine Stufe trägt die Nummer.
    pub unknown: usize,
    /// Dateien in einem Format, das die Sammlung nicht anzeigt.
    pub skipped: usize,
    /// Neu angelegte Verknüpfungen.
    pub added: usize,
    /// Entfernte Verknüpfungen zu Dateien, die es nicht mehr gibt.
    pub removed: usize,
    /// Fotos, die schon verknüpft waren, etwa vom Import oder von Hand. Sie bleiben unverändert.
    pub kept: usize,
}

/// In der alten Tabelle gehört ein Foto zu höchstens drei Stufen. Steht ein Dateiname in mehr
/// Fotoverweisen, ist er zu allgemein (etwa „01“) und der Verweis entscheidet nichts.
const SHARED: usize = 3;

/// Nicht zugeordnetes Foto: Datei, Grund, mögliche Stufen.
pub type Unassigned = [String; 3];
pub(crate) const UNKNOWN_NUMBER: &str = "Keine Stufe mit dieser Nummer";
pub(crate) const DUPLICATE_NUMBER: &str = "Nummer mehrfach vergeben";

struct Entry {
    id: i64,
    code: String,
    /// Mineral, Fundort und Paragenese für den Wortvergleich.
    text: String,
    label: String,
}

// ponytail: Kleinschreibung und einfache Leerzeichen, keine Unicode-Normalisierung. Schreibt ein
// Dateisystem Umlaute zerlegt (NFD, ältere macOS-Datenträger), hilft unicode-normalization.
fn fold(s: &str) -> String {
    s.split_whitespace()
        .collect::<Vec<_>>()
        .join(" ")
        .to_lowercase()
}

fn terms(folded: &str) -> HashSet<&str> {
    folded
        .split(|c: char| !c.is_alphabetic())
        .filter(|word| word.chars().count() >= 3)
        .collect()
}

// Unter Linux können A.jpg und a.jpg zwei verschiedene Fotos sein. Bei den
// importierten Pfaden auf Windows und macOS tolerieren wir abweichende Schreibweisen.
fn path_key(path: &str) -> Cow<'_, str> {
    if cfg!(target_os = "linux") {
        Cow::Borrowed(path)
    } else {
        Cow::Owned(path.to_lowercase())
    }
}

// ponytail: unlesbare Unterordner und Verknüpfungen (Symlinks) werden übergangen.
fn walk(folder: &Path, photos: &mut Vec<PathBuf>, skipped: &mut usize) {
    for entry in std::fs::read_dir(folder).into_iter().flatten().flatten() {
        let path = entry.path();
        match entry.file_type() {
            Ok(kind) if kind.is_dir() => walk(&path, photos, skipped),
            Ok(kind) if kind.is_file() => {
                let extension = path.extension().unwrap_or_default().to_string_lossy();
                if ["jpg", "jpeg", "png", "webp"].contains(&extension.to_lowercase().as_str()) {
                    photos.push(path);
                } else {
                    *skipped += 1;
                }
            }
            _ => {}
        }
    }
}

/// Die Datei fehlt, obwohl ihr Laufwerk erreichbar ist.
// ponytail: prüft nur das Laufwerk (Windows: „E:\“ oder die Netzfreigabe). Unter macOS und Linux
// gilt auch ein nicht eingehängter Datenträger als gelöscht, dort bei Bedarf den Einhängepunkt prüfen.
fn gone(file: &Path) -> bool {
    matches!(file.try_exists(), Ok(false)) && file.ancestors().last().is_some_and(Path::exists)
}

/// Ordnet jedes Foto unter `folder` zu und entfernt Verknüpfungen zu verschwundenen Dateien.
/// Reihenfolge der Regeln: alter Fotoverweis, Nummer am Dateianfang, bei mehrfach vergebener
/// Nummer der Wortvergleich. Was danach offen bleibt, steht in der zurückgegebenen Liste.
pub fn index(db: &mut Connection, folder: &Path) -> Result<(Indexed, Vec<Unassigned>)> {
    let folder = std::path::absolute(folder)?;
    let (mut photos, mut done) = (Vec::new(), Indexed::default());
    walk(&folder, &mut photos, &mut done.skipped);
    // Ohne diese Prüfung löschte ein abgezogenes Laufwerk alle Verknüpfungen.
    ensure!(
        !photos.is_empty(),
        "Im Fotoordner wurden keine Fotos (JPG, PNG, WebP) gefunden. Bestehende Verknüpfungen bleiben erhalten."
    );
    photos.sort();
    let stems: Vec<String> = photos
        .iter()
        .map(|file| fold(&file.file_stem().unwrap_or_default().to_string_lossy()))
        .collect();

    // Alle alten Fotoverweise hintereinander, `starts` führt von der Fundstelle zur Stufe.
    let (mut entries, mut links, mut starts) = (Vec::new(), String::new(), Vec::new());
    {
        let mut stmt = db.prepare(
            "SELECT s.id,code,mineral,coalesce(name,''),companions,
            coalesce(json_extract(original,'$.Fotolink1'),''),coalesce(json_extract(original,'$.Fotolink2'),'')
            FROM active_specimen s LEFT JOIN place p ON p.id=s.place_id ORDER BY s.id",
        )?;
        let mut rows = stmt.query([])?;
        while let Some(row) = rows.next()? {
            let text = |i: usize| row.get::<_, String>(i);
            let (mineral, place, companions) = (text(2)?, text(3)?, text(4)?);
            for link in [text(5)?, text(6)?] {
                if !link.trim().is_empty() {
                    starts.push((links.len(), entries.len()));
                    links.push_str(&fold(&link));
                    links.push('\0');
                }
            }
            entries.push(Entry {
                id: row.get(0)?,
                code: fold(&text(1)?),
                text: fold(&format!("{mineral} {place} {companions}")),
                label: format!("{mineral}, {place}"),
            });
        }
    }
    let mut linked = vec![Vec::new(); photos.len()];
    if !links.is_empty() {
        for hit in AhoCorasick::new(&stems)?.find_overlapping_iter(&links) {
            // „X-1-1“ steht auch in „X-1-10“, dort geht die Nummer aber weiter.
            let longer = links
                .as_bytes()
                .get(hit.end())
                .is_some_and(u8::is_ascii_digit);
            if hit.is_empty() || longer {
                continue;
            }
            let entry = starts[starts.partition_point(|start| start.0 <= hit.start()) - 1].1;
            // Die Fundstellen kommen in der Reihenfolge der Stufen.
            let hits: &mut Vec<usize> = &mut linked[hit.pattern().as_usize()];
            if hits.len() <= SHARED && hits.last() != Some(&entry) {
                hits.push(entry);
            }
        }
    }

    let mut by_code: HashMap<&str, Vec<usize>> = HashMap::new();
    for (i, entry) in entries.iter().enumerate() {
        if !entry.code.is_empty() {
            by_code.entry(&entry.code).or_default().push(i);
        }
    }
    // Manche Nummern enthalten Leerzeichen, deshalb die längste bekannte Nummer am Dateianfang.
    let longest = by_code.keys().map(|code| code.split(' ').count()).max();
    let paths: Vec<String> = photos
        .iter()
        .map(|file| file.to_string_lossy().into_owned())
        .collect();
    // Auch Bilder im Papierkorb bleiben bis zur endgültigen Löschung reserviert.
    let known = db
        .prepare("SELECT id,path FROM photo")?
        .query_map([], |r| Ok((r.get::<_, i64>(0)?, r.get::<_, String>(1)?)))?
        .collect::<rusqlite::Result<Vec<_>>>()?;
    let already: HashSet<_> = known.iter().map(|(_, path)| path_key(path)).collect();
    let (mut targets, mut open) = (Vec::new(), Vec::new());
    for (photo, stem) in stems.iter().enumerate() {
        if already.contains(&path_key(&paths[photo])) {
            done.kept += 1;
            continue;
        }
        let words: Vec<&str> = stem.split(' ').collect();
        let named = (1..=words.len().min(longest.unwrap_or(0)))
            .rev()
            .find_map(|n| Some((by_code.get(words[..n].join(" ").as_str())?, n)));
        let chosen = match named {
            _ if (1..=SHARED).contains(&linked[photo].len()) => {
                done.link += 1;
                linked[photo].clone()
            }
            None => {
                done.unknown += 1;
                open.push([paths[photo].clone(), UNKNOWN_NUMBER.into(), String::new()]);
                continue;
            }
            Some((same, _)) if same.len() == 1 => {
                done.code += 1;
                same.clone()
            }
            Some((same, n)) => {
                let rest = words[n..].join(" ");
                let rest = terms(&rest);
                let mut scores: Vec<_> = same
                    .iter()
                    .map(|&e| (rest.intersection(&terms(&entries[e].text)).count(), e))
                    .collect();
                scores.sort_unstable_by(|a, b| b.cmp(a));
                if scores[0].0 > scores[1].0 {
                    done.words += 1;
                    vec![scores[0].1]
                } else {
                    done.ambiguous += 1;
                    let labels: Vec<_> = same.iter().map(|&e| entries[e].label.as_str()).collect();
                    open.push([
                        paths[photo].clone(),
                        DUPLICATE_NUMBER.into(),
                        labels.join(" | "),
                    ]);
                    continue;
                }
            }
        };
        targets.extend(chosen.into_iter().map(|entry| (entries[entry].id, photo)));
    }

    let tx = db.transaction()?;
    {
        let present: HashSet<&str> = paths.iter().map(String::as_str).collect();
        for (id, path) in known {
            if !present.contains(path.as_str()) && gone(Path::new(&path)) {
                done.removed += tx.execute("DELETE FROM photo WHERE id=? AND specimen_id NOT IN (SELECT specimen_id FROM trash)", [id])?;
            }
        }
        let mut insert = tx.prepare("INSERT OR IGNORE INTO photo(specimen_id,path) VALUES(?,?)")?;
        for (id, photo) in targets {
            done.added += insert.execute(params![id, paths[photo]])?;
        }
    }
    tx.commit()?;
    Ok((done, open))
}
