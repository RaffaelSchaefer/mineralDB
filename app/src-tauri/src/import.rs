mod mapping;
mod reader;

use crate::catalog::{write, Fields};
use anyhow::{ensure, Context, Result};
pub use mapping::Mapping;
use mapping::{Layout, Record};
use percent_encoding::percent_decode_str;
pub use reader::CsvOptions;
use reader::{Row, Source};
use rusqlite::{params, Connection};
use serde::Serialize;
use serde_json::{json, Value};
use std::collections::BTreeMap;
use std::path::{Path, PathBuf};

// Kopfzeile der Tabelle. Die leere elfte Spalte trennt die Fotolinks ab.
const HEADER: [&str; 13] = [
    "A Code",
    "Name",
    "Paragenese",
    "Fundort",
    "Ausbildung",
    "Funddatum",
    "Kaufdatum",
    "Tauschdat.",
    "Kauf-Tauschpreis",
    "Wert DM",
    "",
    "Fotolink auf Datenbank",
    "Zweiter Fotolink auf Datenbank",
];

// Laufwerksbuchstaben auch auf macOS erkennen. So kann beim Umzug der alte
// Fotoordner ersetzt werden, ohne einen fremden Pfad auf dem Gerät zu öffnen.
#[derive(Clone, PartialEq)]
enum PhotoRoot {
    Relative(usize),
    Absolute(PathBuf),
}

#[derive(Clone, PartialEq)]
struct PhotoLink {
    root: PhotoRoot,
    path: PathBuf,
    supported: bool,
}

#[derive(Clone, Copy)]
enum PhotoSource {
    Text,
    ExcelLink,
    OdsLink,
}

impl PhotoLink {
    fn parse(href: &str, source: PhotoSource) -> Option<Self> {
        let normalized = href.trim().replace('\\', "/");
        let mut href = normalized.as_str();
        let uri = href
            .get(..5)
            .is_some_and(|p| p.eq_ignore_ascii_case("file:"));
        if uri {
            href = &href[5..];
            if let Some(location) = href.strip_prefix("//") {
                let (host, _) = location.split_once('/')?;
                if !host.is_empty() && !host.eq_ignore_ascii_case("localhost") {
                    return None;
                }
                href = &location[host.len()..];
            }
        }
        // Keine Netzfreigaben, Gerätepfade oder anderen URL-Schemata.
        if href.starts_with("//") {
            return None;
        }
        let drive = href.strip_prefix('/').unwrap_or(href);
        let mut root = if matches!(
            drive.as_bytes(),
            [b'a'..=b'z' | b'A'..=b'Z', b':', b'/', ..]
        ) {
            href = &drive[3..];
            PhotoRoot::Absolute(format!("{}:\\", &drive[..1]).into())
        } else if let Some(rest) = href.strip_prefix('/') {
            href = rest;
            PhotoRoot::Absolute("/".into())
        } else if uri {
            return None;
        } else {
            PhotoRoot::Relative(0)
        };
        // In einem ausgeschriebenen Dateipfad gehören # und % zum Namen.
        let encoded = uri || !matches!(source, PhotoSource::Text);
        if encoded {
            href = href.split('#').next()?;
        }
        let mut path = PathBuf::new();
        for part in href.split('/') {
            match part {
                "" | "." => continue,
                ".." if path.as_os_str().is_empty() => {
                    let PhotoRoot::Relative(up) = &mut root else {
                        return None;
                    };
                    *up += 1;
                }
                _ => {
                    let name = if encoded {
                        percent_decode_str(part).decode_utf8().ok()?
                    } else {
                        part.into()
                    };
                    if name == ".." || name.contains(['/', '\\', ':', '\0']) {
                        return None;
                    }
                    path.push(&*name);
                }
            }
        }
        // Auch außerhalb der Fotospalten können Bilder verlinkt sein. Verweise
        // auf Dokumente lösen keine Fotofrage aus.
        let supported = match path.extension()?.to_str()?.to_ascii_lowercase().as_str() {
            "jpg" | "jpeg" | "png" | "webp" => true,
            "tif" | "tiff" | "cpt" | "bmp" | "gif" | "heic" | "heif" | "avif" | "dng" | "raw"
            | "cr2" | "cr3" | "nef" | "arw" | "psd" | "svg" | "jxl" => false,
            _ => return None,
        };
        // Bei einem ODS-Hyperlink führt das erste „../“ aus dem Paket.
        if matches!(source, PhotoSource::OdsLink) {
            if let PhotoRoot::Relative(up) = &mut root {
                *up = up.saturating_sub(1);
            }
        }
        Some(Self {
            root,
            path,
            supported,
        })
    }

    fn find(&self, table: &Path, folder: Option<&PhotoFolder>) -> Option<PathBuf> {
        let file = if let Some(folder) = folder {
            let mut parts = self.path.components();
            let relative =
                if parts.any(|part| part.as_os_str().eq_ignore_ascii_case("Fotodatenbank")) {
                    parts.as_path()
                } else {
                    &self.path
                };
            let file = folder.path.join(relative);
            // Auch Verknüpfungen in Unterordnern dürfen nicht aus dem gewählten
            // Ordner führen. Gespeichert wird der Pfad wie im Fotoindex.
            if !file.canonicalize().ok()?.starts_with(&folder.canonical) {
                return None;
            }
            file
        } else {
            let base = match &self.root {
                PhotoRoot::Relative(up) => table.parent()?.ancestors().nth(*up)?,
                PhotoRoot::Absolute(root) if root.is_absolute() => root.as_path(),
                PhotoRoot::Absolute(_) => return None,
            };
            base.join(&self.path)
        };
        file.is_file().then_some(file)
    }
}

struct PhotoFolder {
    path: PathBuf,
    canonical: PathBuf,
}

impl PhotoFolder {
    fn new(path: &Path) -> Result<Self> {
        let message =
            "Der Fotoordner ist nicht erreichbar. Verbinde das Laufwerk oder ändere die Auswahl.";
        let path = std::path::absolute(path).context(message)?;
        ensure!(path.is_dir(), message);
        let canonical = path.canonicalize().context(message)?;
        Ok(Self { path, canonical })
    }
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

fn preview_text(text: &str) -> String {
    let mut preview: String = text.chars().take(160).collect();
    if preview.len() < text.len() {
        preview.pop();
        preview.push('…');
    }
    preview
}

fn preview_cells(row: &Row) -> Vec<String> {
    row.cells.iter().map(|cell| preview_text(cell)).collect()
}

/// Nur der geprüfte Stand darf geschrieben werden. Weder ein Blattwechsel
/// noch die Korrektur der CSV-Einstellungen öffnet die Datei ein zweites Mal.
pub struct Table {
    path: PathBuf,
    source: Source,
    sheet: usize,
    csv: Option<CsvOptions>,
    rows: std::sync::Arc<[Row]>,
    header: usize,
    start: usize,
    layout: Layout,
    records: Vec<Record>,
}

#[derive(Serialize, Debug, Default, PartialEq)]
pub struct PhotoStats {
    pub photos: usize,
    pub missing: usize,
    pub unsupported: usize,
}

#[derive(Serialize, Debug, PartialEq)]
pub struct Imported {
    pub specimens: usize,
    pub links: usize,
    pub photos: usize,
    pub missing: usize,
    pub unsupported: usize,
}

/// Der bisherige Kommandozeilenimport bleibt auf das bekannte Format begrenzt.
/// Fremde Tabellen benötigen eine ausdrückliche Zuordnung im Assistenten.
pub fn read(path: &Path) -> Result<Table> {
    let mut table = Table::open(path)?;
    ensure!(
        table.layout.legacy,
        "Bitte die Spalten im Import-Assistenten zuordnen."
    );
    let (records, _) = table
        .layout
        .suggested
        .apply(table.data(), &table.layout, table.ods())?;
    ensure!(!records.is_empty(), "Die Datei enthält keine Stufen.");
    table.records = records;
    Ok(table)
}

impl Table {
    pub(crate) fn open(path: &Path) -> Result<Self> {
        let path = std::path::absolute(path)?;
        let mut source = Source::open(&path)?;
        let csv = source.csv();
        for sheet in 0..source.sheets().len() {
            let rows = source.rows(sheet, csv.clone())?;
            if let Some(first) = rows.first() {
                let header = first.number;
                let layout = Layout::new(&rows)?;
                return Ok(Self {
                    path,
                    source,
                    sheet,
                    csv,
                    rows,
                    header,
                    start: 0,
                    layout,
                    records: Vec::new(),
                });
            }
        }
        anyhow::bail!("Die Datei enthält keine Stufen.")
    }

    fn ods(&self) -> bool {
        self.path
            .extension()
            .is_some_and(|s| s.eq_ignore_ascii_case("ods"))
    }

    fn data(&self) -> &[Row] {
        self.rows.get(self.start + 1..).unwrap_or_default()
    }

    pub(crate) fn configure(
        &mut self,
        sheet: usize,
        header: Option<usize>,
        csv: Option<CsvOptions>,
    ) -> Result<Value> {
        self.records.clear();
        let changed = sheet != self.sheet || csv != self.csv;
        let new_rows = changed
            .then(|| self.source.rows(sheet, csv.clone()))
            .transpose()?;
        let rows = new_rows.as_ref().unwrap_or(&self.rows);
        let header = header.unwrap_or_else(|| rows.first().map_or(1, |r| r.number));
        let start = rows
            .binary_search_by_key(&header, |r| r.number)
            .unwrap_or(rows.len());
        self.layout = Layout::new(&rows[start..])?;
        if let Some(new_rows) = new_rows {
            self.rows = new_rows;
            self.sheet = sheet;
            self.csv = csv;
        }
        self.header = header;
        self.start = start;
        Ok(self.info())
    }

    pub(crate) fn info(&self) -> Value {
        let data = self.data();
        let suggested = &self.layout.suggested;
        // Auch Verweise hinter der Vorschau zählen. Ihre Ziele bleiben im Import.
        let mut has_links = vec![false; suggested.columns.len()];
        for (index, target) in data.iter().flat_map(|row| &row.links) {
            if !target.trim().is_empty() {
                has_links[*index] = true;
            }
        }
        let columns = suggested
            .columns
            .iter()
            .map(|column| {
                let i = column.index;
                let sample = data
                    .iter()
                    .take(50)
                    .filter_map(|row| row.cells.get(i))
                    .find(|s| !s.trim().is_empty())
                    .map_or("", String::as_str);
                json!({
                    "name": self.layout.names[i],
                    "letter": mapping::letter(i),
                    "target": column.target,
                    "hasLinks": has_links[i],
                    "sample": preview_text(sample)
                })
            })
            .collect::<Vec<_>>();
        let preview = data
            .iter()
            .take(4)
            .map(|row| json!({"number":row.number,"cells":preview_cells(row)}))
            .collect::<Vec<_>>();
        json!({
            "name": self.path.file_name().unwrap_or_default().to_string_lossy(),
            "sheets": self.source.sheets(), "sheet": self.sheet, "csv":self.csv,
            "header": self.header, "last": self.rows.last().map_or(0, |r|r.number),
            "columns":columns,"preview":preview,"count":data.len(),
            "currency":suggested.currency, "legacy":self.layout.legacy
        })
    }

    /// Der Index zählt auch Zeilen mit fehlendem Mineral. Hinweise beziehen
    /// sich auf die Zeilennummer im Blatt, einschließlich leerer Zeilen.
    pub(crate) fn sample(
        &self,
        mapping: Mapping,
        index: Option<usize>,
        row: Option<usize>,
        lang: crate::Language,
    ) -> Result<Value> {
        let data = self.data();
        let invalid = lang.t("Bitte eine Datenzeile auswählen.", "Choose a data row.");
        let index = match (index, row) {
            (Some(i), None) => Some(i),
            (None, Some(n)) => data.binary_search_by_key(&n, |r| r.number).ok(),
            _ => None,
        }
        .context(invalid)?;
        let row = data.get(index).context(invalid)?;
        let (records, warnings) =
            mapping.apply(std::slice::from_ref(row), &self.layout, self.ods())?;
        let record = records.first();
        Ok(json!({
            "number": row.number,
            "index": index,
            "cells": preview_cells(row),
            "fields": record.map(|r| &r.fields),
            "links": record.map_or(0, |r| r.links.len()),
            "invalid": !warnings.invalid.is_empty(),
            "acquisition": !warnings.acquisition.is_empty()
        }))
    }

    pub(crate) fn check(&mut self, mapping: Mapping) -> Result<Value> {
        self.records.clear();
        let (records, warnings) = mapping.apply(self.data(), &self.layout, self.ods())?;
        self.records = records;
        let data = self.data();
        let rows = self
            .records
            .iter()
            .take(8)
            .map(|r| {
                json!({
                    "number":data[r.index].number, "fields":r.fields
                })
            })
            .collect::<Vec<_>>();
        let mut review = json!(warnings);
        review["rows"] = json!(rows);
        review["links"] = json!(self.links());
        review["specimens"] = json!(self.specimens());
        review["legacy"] = json!(self.layout.legacy);
        Ok(review)
    }

    pub fn specimens(&self) -> usize {
        self.records.len()
    }

    pub fn links(&self) -> usize {
        self.records.iter().map(|r| r.links.len()).sum()
    }

    fn scan(
        &self,
        folder: Option<&Path>,
        mut found: impl FnMut(usize, PathBuf),
    ) -> Result<PhotoStats> {
        ensure!(!self.records.is_empty(), "Bitte die Tabelle zuerst prüfen.");
        let folder = folder.map(PhotoFolder::new).transpose()?;
        let mut stats = PhotoStats::default();
        for (row, record) in self.records.iter().enumerate() {
            for link in &record.links {
                if !link.supported {
                    stats.unsupported += 1;
                } else if let Some(path) = link.find(&self.path, folder.as_ref()) {
                    stats.photos += 1;
                    found(row, path);
                } else {
                    stats.missing += 1;
                }
            }
        }
        Ok(stats)
    }

    pub fn preview(&self, folder: Option<&Path>) -> Result<PhotoStats> {
        self.scan(folder, |_, _| {})
    }

    pub fn import(
        &self,
        db: &mut Connection,
        link_photos: bool,
        folder: Option<&Path>,
    ) -> Result<Imported> {
        self.import_for_setup(db, link_photos, folder, false)
    }

    pub(crate) fn import_for_setup(
        &self,
        db: &mut Connection,
        link_photos: bool,
        folder: Option<&Path>,
        index_selected: bool,
    ) -> Result<Imported> {
        ensure!(!self.records.is_empty(), "Bitte die Tabelle zuerst prüfen.");
        let links = self.links();
        let mut files = Vec::new();
        // Laufwerke und Bilder können seit der Vorschau verschwunden sein.
        let stats = if link_photos && links > 0 {
            let stats = self.scan(folder, |row, path| files.push((row, path)))?;
            ensure!(
                stats.photos > 0 || index_selected,
                "Keine Fotos gefunden. Überspringe die Fotopfade oder wähle einen Ordner für den Index."
            );
            stats
        } else {
            PhotoStats::default()
        };

        let tx = db.transaction()?;
        ensure!(
            !tx.prepare("SELECT 1 FROM active_specimen")?.exists([])?,
            "Ein Erstimport ist nur in eine leere Sammlung möglich."
        );
        let mut ids = Vec::with_capacity(self.specimens());
        let data = self.data();
        for record in &self.records {
            let row = &data[record.index];
            let original: BTreeMap<_, _> = self
                .layout
                .keys
                .iter()
                .enumerate()
                .filter_map(|(i, key)| {
                    let value = row.cells.get(i).map_or("", String::as_str);
                    // Im alten Format war K eine unbenannte Trennspalte.
                    if self.layout.legacy && i == 10 && value.is_empty() {
                        return None;
                    }
                    Some((key, value))
                })
                .collect();
            ids.push(write(
                &tx,
                None,
                &record.fields,
                record.photo_ref,
                Some(serde_json::to_string(&original)?),
            )?);
        }
        let mut photos = 0;
        {
            let mut insert =
                tx.prepare("INSERT OR IGNORE INTO photo(specimen_id,path) VALUES(?,?)")?;
            for (row, file) in files {
                photos += insert.execute(params![ids[row], file.to_string_lossy()])?;
            }
        }
        tx.commit()?;
        Ok(Imported {
            specimens: self.specimens(),
            links,
            photos,
            missing: stats.missing,
            unsupported: stats.unsupported,
        })
    }
}
