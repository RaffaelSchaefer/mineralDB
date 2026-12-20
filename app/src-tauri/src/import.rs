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
    links: Vec<String>,
}

impl From<(Row, Vec<String>)> for Legacy {
    fn from((row, links): (Row, Vec<String>)) -> Self {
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
fn rows(xml: impl BufRead) -> Result<Vec<(Row, Vec<String>)>> {
    let mut reader = quick_xml::Reader::from_reader(xml);
    reader.config_mut().expand_empty_elements = true;
    let (mut buf, mut skipped, mut rows) = (Vec::new(), Vec::new(), Vec::new());
    let (mut row, mut column, mut cell) = (Row::default(), 0usize, String::new());
    let mut links: Vec<String> = Vec::new();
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
                        if !links.iter().any(|l| *l == href) {
                            links.push(href.into_owned());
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

/// Datei, auf die ein Verweis der Tabelle zeigt, sofern sie vorhanden ist und sich anzeigen
/// lässt. ODF behandelt die Tabelle dabei wie einen Ordner: Das erste `../` führt in den Ordner,
/// in dem sie liegt.
// ponytail: nur relative Verweise, wie LibreOffice sie für Dateien auf demselben Laufwerk
// schreibt. Absolute (file:///…) finden hier keine Datei und bleiben unverknüpft.
fn linked(ods: &Path, href: &str) -> Option<PathBuf> {
    let mut file = ods.to_path_buf();
    for part in href.split('#').next()?.split('/') {
        match part {
            "" | "." => {}
            ".." => {
                file.pop();
            }
            _ => file.push(&*percent_decode_str(part).decode_utf8().ok()?),
        }
    }
    let extension = file.extension()?.to_str()?.to_lowercase();
    (["jpg", "jpeg", "png", "webp"].contains(&extension.as_str()) && file.is_file()).then_some(file)
}

#[derive(Serialize, Debug, PartialEq)]
pub struct Imported {
    pub specimens: usize,
    /// Verknüpfte Fotos.
    pub photos: usize,
    /// Verweise auf Fotos in der Tabelle.
    pub links: usize,
}

pub fn import(db: &mut Connection, path: &Path) -> Result<Imported> {
    let path = &std::path::absolute(path)?;
    let expected = "Erwartet wird die ODS-Tabelle der Sammlung";
    let mut archive = zip::ZipArchive::new(std::fs::File::open(path)?).context(expected)?;
    let content = BufReader::new(archive.by_name("content.xml").context(expected)?);
    let mut table = rows(content).context(expected)?.into_iter();
    ensure!(
        table
            .next()
            .is_some_and(|(header, _)| header.iter().map(|c| c.trim()).eq(HEADER)),
        "Die Tabelle beginnt nicht mit den Spalten der Sammlung (A Code, Name, Paragenese …)."
    );
    let records: Vec<Legacy> = table.map(Legacy::from).collect();
    ensure!(!records.is_empty(), "Die Datei enthält keine Stufen.");
    let tx = db.transaction()?;
    ensure!(
        !tx.query_row("SELECT EXISTS(SELECT 1 FROM specimen)", [], |r| r
            .get::<_, bool>(0))?,
        "Ein Erstimport ist nur in eine leere Sammlung möglich."
    );
    let mut done = Imported {
        specimens: records.len(),
        photos: 0,
        links: 0,
    };
    for r in &records {
        let photo = !r.photo1.trim().is_empty() || !r.photo2.trim().is_empty();
        let id = write(
            &tx,
            None,
            &r.fields(),
            photo,
            Some(serde_json::to_string(r)?),
        )?;
        done.links += r.links.len();
        for file in r.links.iter().filter_map(|href| linked(path, href)) {
            done.photos += tx
                .prepare_cached("INSERT OR IGNORE INTO photo(specimen_id,path) VALUES(?,?)")?
                .execute(params![id, file.to_string_lossy()])?;
        }
    }
    tx.commit()?;
    Ok(done)
}
