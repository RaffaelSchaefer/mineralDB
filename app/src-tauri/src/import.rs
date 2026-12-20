use crate::catalog::{write, Fields};
use anyhow::{ensure, Context, Result};
use percent_encoding::percent_decode_str;
use quick_xml::escape::resolve_xml_entity;
use quick_xml::events::{BytesStart, Event};
use quick_xml::XmlVersion;
use regex::Regex;
use rusqlite::{params, Connection};
use serde::Serialize;
use std::io::{BufRead, BufReader};
use std::path::{Path, PathBuf};
use std::sync::LazyLock;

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
type Row = [String; HEADER.len()];

// ODF behandelt die Tabelle wie einen Ordner. Das erste „../“ führt in den Ordner
// der ODS-Datei. Beim Umzug ersetzen wir stattdessen den alten Fotoordner.
#[derive(Clone, PartialEq)]
struct PhotoLink {
    up: usize,
    path: PathBuf,
    supported: bool,
}

impl PhotoLink {
    fn parse(href: &str) -> Option<Self> {
        let href = href.split('#').next()?;
        if href.starts_with('/') {
            return None;
        }
        let mut path = PathBuf::new();
        let mut up = 0;
        for part in href.split('/') {
            match part {
                "" | "." => continue,
                ".." if path.as_os_str().is_empty() => up += 1,
                _ => {
                    // Nur lokale, relative Pfade. Kein URL-Schema, Laufwerksbuchstabe
                    // oder maskierter Verzeichniswechsel innerhalb eines Namens.
                    let name = percent_decode_str(part).decode_utf8().ok()?;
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
        Some(Self {
            up,
            path,
            supported,
        })
    }

    fn find(&self, ods: &Path, folder: Option<&PhotoFolder>) -> Option<PathBuf> {
        let file = if let Some(folder) = folder {
            let relative = self
                .path
                .strip_prefix("Fotodatenbank")
                .unwrap_or(&self.path);
            let file = folder.path.join(relative);
            // Auch Verknüpfungen in Unterordnern dürfen nicht aus dem gewählten
            // Ordner führen. Gespeichert wird der Pfad wie im Fotoindex.
            if !file.canonicalize().ok()?.starts_with(&folder.canonical) {
                return None;
            }
            file
        } else {
            ods.ancestors().nth(self.up)?.join(&self.path)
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

#[derive(Serialize)]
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
    // Ziele aller Verweise der Zeile. Fotos sind auch außerhalb der Fotospalten verlinkt.
    #[serde(skip)]
    links: Vec<PhotoLink>,
}

impl From<(Row, Vec<PhotoLink>)> for Legacy {
    fn from((row, links): (Row, Vec<PhotoLink>)) -> Self {
        let [code, name, companions, place, form, found, bought, traded, price, value, _, photo1, photo2] =
            row;
        Legacy {
            code,
            name,
            place,
            form,
            companions,
            found,
            bought,
            traded,
            price,
            value,
            photo1,
            photo2,
            links,
        }
    }
}

fn repeated(element: &BytesStart, attribute: &str) -> Result<usize> {
    Ok(match element.try_get_attribute(attribute)? {
        Some(a) => a.value.parse()?,
        None => 1,
    })
}

/// Liest aus dem `content.xml` einer ODS-Datei die gefüllten Zeilen der ersten Tabelle mit
/// Inhalt, jeweils mit den Zielen ihrer Verweise. Jede Zelle enthält den angezeigten Text,
/// Absätze sind durch Zeilenumbrüche getrennt.
// ponytail: erkennt Elemente an den üblichen Präfixen (table:, text:, office:), die LibreOffice,
// Excel und Google schreiben. Bei frei gewählten Präfixen auf quick_xml::NsReader umstellen.
fn rows(xml: impl BufRead) -> Result<Vec<(Row, Vec<PhotoLink>)>> {
    let mut reader = quick_xml::Reader::from_reader(xml);
    reader.config_mut().expand_empty_elements = true;
    let (mut buf, mut skipped, mut rows) = (Vec::new(), Vec::new(), Vec::new());
    let (mut row, mut column, mut cell) = (Row::default(), 0usize, String::new());
    let mut links = Vec::new();
    let (mut row_count, mut cell_count, mut paragraphs, mut in_paragraph) = (1, 1, 0, false);
    loop {
        match reader.read_event_into(&mut buf)? {
            Event::Start(e) => match e.name().0 {
                "table:table-row" => {
                    (row, column) = (Row::default(), 0);
                    links.clear();
                    row_count = repeated(&e, "table:number-rows-repeated")?;
                }
                "table:table-cell" | "table:covered-table-cell" => {
                    cell.clear();
                    paragraphs = 0;
                    cell_count = repeated(&e, "table:number-columns-repeated")?;
                }
                // Ein Kommentar an der Zelle gehört nicht zu ihrem Inhalt.
                "office:annotation" => {
                    reader.read_to_end_into(e.name(), &mut skipped)?;
                }
                "text:p" => {
                    if paragraphs > 0 {
                        cell.push('\n');
                    }
                    paragraphs += 1;
                    in_paragraph = true;
                }
                "text:a" => {
                    if let Some(href) = e.try_get_attribute("xlink:href")? {
                        let href = href.normalized_value(XmlVersion::Implicit1_0)?;
                        if let Some(link) = PhotoLink::parse(&href) {
                            if !links.contains(&link) {
                                links.push(link);
                            }
                        }
                    }
                }
                "text:s" => cell.push_str(&" ".repeat(repeated(&e, "text:c")?)),
                "text:tab" => cell.push('\t'),
                "text:line-break" => cell.push('\n'),
                _ => {}
            },
            Event::Text(text) if in_paragraph => cell.push_str(&text),
            Event::GeneralRef(entity) if in_paragraph => match entity.resolve_char_ref()? {
                Some(c) => cell.push(c),
                None => cell.push_str(
                    resolve_xml_entity(&entity)
                        .with_context(|| format!("Unbekanntes Zeichen &{};", &*entity))?,
                ),
            },
            Event::End(e) => match e.name().0 {
                "text:p" => in_paragraph = false,
                // Ab der vierzehnten Spalte folgt nur noch Füllung bis zum Blattrand.
                "table:table-cell" | "table:covered-table-cell" => {
                    for slot in row.iter_mut().skip(column).take(cell_count) {
                        slot.clone_from(&cell);
                    }
                    column = column.saturating_add(cell_count);
                }
                "table:table-row" if row.iter().any(|c| !c.trim().is_empty()) => {
                    let filled = (std::mem::take(&mut row), std::mem::take(&mut links));
                    rows.resize(rows.len() + row_count, filled);
                }
                "table:table" if !rows.is_empty() => break,
                _ => {}
            },
            Event::Eof => break,
            _ => {}
        }
        buf.clear();
    }
    Ok(rows)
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

/// Die geprüften Daten bleiben bis zum Import im Speicher. Eine spätere Änderung
/// der ODS-Datei kann den bestätigten Umfang nicht mehr verändern.
pub struct Table {
    path: PathBuf,
    records: Vec<Legacy>,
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

pub fn read(path: &Path) -> Result<Table> {
    let path = std::path::absolute(path)?;
    let expected = "Erwartet wird die .ods Tabelle der Sammlung";
    let file = std::fs::File::open(&path).context("Die ODS-Datei konnte nicht geöffnet werden.")?;
    let mut archive = zip::ZipArchive::new(file).context(expected)?;
    let content = BufReader::new(archive.by_name("content.xml").context(expected)?);
    let mut table = rows(content).context(expected)?.into_iter();
    ensure!(
        table
            .next()
            .is_some_and(|(header, _)| header.iter().map(|c| c.trim()).eq(HEADER)),
        "Die Spalten dieser Tabelle passen nicht zur Sammlung. Wähle eine ODS-Datei mit den Spalten A Code, Name, Paragenese …"
    );
    let records: Vec<Legacy> = table.map(Legacy::from).collect();
    ensure!(!records.is_empty(), "Die Datei enthält keine Stufen.");
    Ok(Table { path, records })
}

impl Table {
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
        let links = self.links();
        let mut files = Vec::new();
        // Laufwerke und Bilder können seit der Vorschau verschwunden sein.
        let stats = if link_photos && links > 0 {
            let stats = self.scan(folder, |row, path| files.push((row, path)))?;
            ensure!(
                stats.photos > 0,
                "Keine Fotos gefunden. Ändere den Fotoordner oder importiere nur die Stufen."
            );
            stats
        } else {
            PhotoStats::default()
        };

        let tx = db.transaction()?;
        ensure!(
            !tx.query_row("SELECT EXISTS(SELECT 1 FROM specimen)", [], |r| r
                .get::<_, bool>(0))?,
            "Ein Erstimport ist nur in eine leere Sammlung möglich."
        );
        let mut ids = Vec::with_capacity(self.specimens());
        for r in &self.records {
            let photo =
                !r.links.is_empty() || !r.photo1.trim().is_empty() || !r.photo2.trim().is_empty();
            ids.push(write(
                &tx,
                None,
                &r.fields(),
                photo,
                Some(serde_json::to_string(r)?),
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
