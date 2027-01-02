use super::{cents, reader::Row, Fields, PhotoLink, PhotoRoot, PhotoSource, HEADER};
use anyhow::{ensure, Result};
use regex::Regex;
use serde::{Deserialize, Serialize};
use std::collections::{HashMap, HashSet};
use std::sync::LazyLock;

#[derive(Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum Target {
    Skip,
    Code,
    Mineral,
    Place,
    Form,
    Companions,
    Kind,
    Source,
    Year,
    Found,
    Bought,
    Traded,
    Price,
    Value,
    Photo,
}

#[derive(Serialize, Deserialize)]
pub struct Column {
    pub index: usize,
    pub target: Target,
}

#[derive(Deserialize)]
pub struct Mapping {
    pub columns: Vec<Column>,
    pub separators: HashMap<Target, String>,
    pub currency: String,
}

fn normalized(name: &str) -> String {
    name.to_lowercase()
        .chars()
        .filter(|c| c.is_alphanumeric())
        .collect()
}

fn suggest(name: &str) -> Target {
    use Target::*;
    match normalized(name).as_str() {
        "acode" | "code" | "nr" | "nummer" | "stufennummer" | "sammlungsnummer"
        | "inventarnummer" | "inventarnr" | "id" | "number" | "specimennumber"
        | "cataloguenumber" | "catalognumber" => Code,
        "mineral" | "mineralname" | "name" | "mineralien" | "species" | "bezeichnung" => Mineral,
        "fundort" | "fundstelle" | "lokalität" | "locality" | "location" | "ort" | "grube"
        | "land" | "region" | "mine" | "town" | "country" | "city" => Place,
        "ausbildung" | "ausprägung" | "habit" | "form" => Form,
        "paragenese" | "begleitminerale" | "begleitmineralien" | "associatedminerals"
        | "companions" => Companions,
        "erwerb" | "erwerbsart" | "acquisition" | "acquisitiontype" => Kind,
        "quelle" | "verkäufer" | "source" | "seller" | "dealer" => Source,
        "jahr" | "erwerbsjahr" | "year" => Year,
        "funddatum" | "datefound" => Found,
        "kaufdatum" | "purchasedate" => Bought,
        "tauschdat" | "tauschdatum" | "tradedate" => Traded,
        "preis" | "kaufpreis" | "kauftauschpreis" | "price" | "purchaseortradeprice" => Price,
        "wert" | "wertdm" | "werteur" | "werteuro" | "value" | "valuedm" | "valueeur" => Value,
        "fotolinkaufdatenbank"
        | "zweiterfotolinkaufdatenbank"
        | "fotolink1"
        | "fotolink2"
        | "foto"
        | "fotos"
        | "fotolink"
        | "fotopfad"
        | "fotopfade"
        | "bild"
        | "bildpfad"
        | "photo"
        | "photos"
        | "photopath"
        | "photopaths" => Photo,
        _ => Skip,
    }
}

pub(super) fn letter(mut index: usize) -> String {
    let mut name = String::new();
    loop {
        name.insert(0, (b'A' + (index % 26) as u8) as char);
        if index < 26 {
            return name;
        }
        index = index / 26 - 1;
    }
}

pub(super) struct Layout {
    pub names: Vec<String>,
    pub keys: Vec<String>,
    pub legacy: bool,
    pub suggested: Mapping,
}

impl Layout {
    pub fn new(rows: &[Row]) -> Result<Self> {
        let width = rows.iter().map(|r| r.cells.len()).max().unwrap_or(0);
        // Originaldaten und Zuordnung dürfen eine dünn besetzte Tabelle nicht
        // unbegrenzt zu einem Rechteck vervielfachen.
        ensure!(
            width.saturating_mul(rows.len()) <= 8_388_608,
            "Die Tabelle ist zu groß."
        );
        let mut names = rows.first().map(|r| r.cells.clone()).unwrap_or_default();
        names.resize(width, String::new());
        for name in &mut names {
            *name = name.trim().to_owned();
        }
        let legacy = names
            .iter()
            .take(HEADER.len())
            .map(String::as_str)
            .eq(HEADER);
        // Der eigene Excel-Export enthält das abgeleitete Land neben dem vollständigen Fundort.
        let full_place = names
            .iter()
            .any(|name| matches!(normalized(name).as_str(), "fundort" | "locality"));
        let mut keys = Vec::new();
        let mut used = HashSet::new();
        let mut columns = Vec::new();
        let mut currency = "EUR";
        for (index, name) in names.iter().enumerate() {
            let mut target = suggest(name);
            if full_place && matches!(normalized(name).as_str(), "land" | "country") {
                target = Target::Skip;
            }
            if target == Target::Value && normalized(name).ends_with("dm") {
                currency = "DM";
            }
            columns.push(Column { index, target });
            // Originalschlüssel des alten Formats werden auch vom Fotoindex gelesen.
            let mut key = if legacy && index < HEADER.len() {
                [
                    "A_Code",
                    "Name",
                    "Paragenese",
                    "Fundort",
                    "Ausbildung",
                    "Funddatum",
                    "Kaufdatum",
                    "Tauschdatum",
                    "Kauf_Tauschpreis",
                    "Wert_DM",
                    "K",
                    "Fotolink1",
                    "Fotolink2",
                ][index]
                    .into()
            } else if name.is_empty() {
                letter(index)
            } else {
                name.clone()
            };
            while !used.insert(key.clone()) {
                key.push_str(&format!(" ({})", letter(index)));
            }
            keys.push(key);
        }
        // Wiederholen sich sehr lange Überschriften in jeder Originalzeile,
        // kann schon eine kleine Quelldatei die Datenbank unverhältnismäßig vergrößern.
        let key_bytes = keys.iter().map(String::len).sum::<usize>();
        ensure!(
            key_bytes.saturating_mul(rows.len()) <= 256 * 1024 * 1024,
            "Die Tabelle ist zu groß."
        );
        Ok(Self {
            names,
            keys,
            legacy,
            suggested: Mapping {
                columns,
                separators: HashMap::new(),
                currency: currency.into(),
            },
        })
    }
}

pub(super) struct Record {
    pub index: usize,
    pub fields: Fields,
    pub links: Vec<PhotoLink>,
    pub photo_ref: bool,
}

#[derive(Default, Serialize)]
pub(super) struct Warnings {
    pub missing: Vec<usize>,
    pub invalid: Vec<usize>,
    pub duplicates: Vec<usize>,
    pub acquisition: Vec<usize>,
}

impl Mapping {
    pub(super) fn apply(
        &self,
        rows: &[Row],
        layout: &Layout,
        ods: bool,
    ) -> Result<(Vec<Record>, Warnings)> {
        let mut seen = HashSet::new();
        ensure!(
            matches!(self.currency.as_str(), "DM" | "EUR")
                && self.columns.len() == layout.names.len()
                && self
                    .columns
                    .iter()
                    .all(|c| c.index < layout.names.len() && seen.insert(c.index))
                && self.separators.values().all(|s| s.len() <= 64),
            "Bitte die Spaltenzuordnung prüfen."
        );
        ensure!(
            self.columns.iter().any(|c| c.target == Target::Mineral),
            "Bitte eine Spalte für das Mineral wählen."
        );
        let mut targets = vec![Target::Skip; self.columns.len()];
        for column in &self.columns {
            targets[column.index] = column.target;
        }
        let mut warnings = Warnings::default();
        let mut records = Vec::with_capacity(rows.len());
        let mut codes = HashMap::new();
        for (index, row) in rows.iter().enumerate() {
            let mut fields = Fields {
                currency: self.currency.clone(),
                ..Fields::default()
            };
            let (mut value, mut found, mut bought, mut traded) =
                (String::new(), String::new(), String::new(), String::new());
            for column in &self.columns {
                use Target::*;
                let text = row.cells.get(column.index).map_or("", |s| s.trim());
                let dest = match column.target {
                    Skip | Photo => continue,
                    Code => &mut fields.code,
                    Mineral => &mut fields.mineral,
                    Place => &mut fields.place,
                    Form => &mut fields.form,
                    Companions => &mut fields.companions,
                    Kind => &mut fields.kind,
                    Year => &mut fields.year,
                    Source => &mut fields.source,
                    Price => &mut fields.price,
                    Value => &mut value,
                    Found => &mut found,
                    Bought => &mut bought,
                    Traded => &mut traded,
                };
                if !text.is_empty() {
                    if !dest.is_empty() {
                        dest.push_str(
                            self.separators
                                .get(&column.target)
                                .map_or(", ", String::as_str),
                        );
                    }
                    dest.push_str(text);
                }
            }
            if fields.mineral.is_empty() {
                warnings.missing.push(row.number);
                if !layout.legacy {
                    continue;
                }
            }
            let (links, photo_ref) = photos(row, &targets, layout.legacy, ods);
            fields.cents = if layout.legacy {
                cents(&value)
            } else {
                amount(&value, &self.currency)
            };
            if !value.is_empty() && fields.cents.is_none() {
                warnings.invalid.push(row.number);
            }
            if !acquisition(&mut fields, &found, &bought, &traded) {
                warnings.acquisition.push(row.number);
            }
            if !fields.code.is_empty() {
                *codes.entry(fields.code.to_ascii_lowercase()).or_insert(0) += 1;
            }
            records.push(Record {
                index,
                fields,
                photo_ref,
                links,
            });
        }
        warnings.duplicates = records
            .iter()
            .filter(|r| {
                codes
                    .get(&r.fields.code.to_ascii_lowercase())
                    .is_some_and(|n| *n > 1)
            })
            .map(|r| rows[r.index].number)
            .collect();
        Ok((records, warnings))
    }
}

// Die Reihenfolge der Fotoverweise bestimmt das erste Bild. Auch mitten im
// Namen kann ein Foto verlinkt sein. Die Beschriftung ist dann kein Pfad.
fn photos(row: &Row, targets: &[Target], legacy: bool, ods: bool) -> (Vec<PhotoLink>, bool) {
    let mut candidates = Vec::new();
    let source = if ods {
        PhotoSource::OdsLink
    } else {
        PhotoSource::ExcelLink
    };
    let mut reference = false;
    for (col, href) in &row.links {
        if (targets[*col] != Target::Skip || (legacy && *col == 10)) && !href.is_empty() {
            if let Some(link) = PhotoLink::parse(href, source) {
                candidates.push((*col, link));
            }
        }
    }
    for (i, text) in row.cells.iter().enumerate() {
        if targets[i] != Target::Photo || text.trim().is_empty() {
            continue;
        }
        reference = true;
        if row.links.iter().any(|(col, _)| *col == i) {
            continue;
        }
        for line in text.lines() {
            if let Some(link) = PhotoLink::parse(line, PhotoSource::Text) {
                if !legacy || matches!(link.root, PhotoRoot::Absolute(_)) {
                    candidates.push((i, link));
                }
            }
        }
    }
    candidates.sort_by_key(|(i, _)| *i);
    let mut links = Vec::new();
    for (_, link) in candidates {
        if !links.contains(&link) {
            links.push(link);
        }
    }
    reference |= !links.is_empty();
    (links, reference)
}

fn amount(text: &str, currency: &str) -> Option<i64> {
    // Fremde Währungen weder umrechnen noch als ausgewählte Währung ausgeben.
    let text = text
        .strip_suffix(currency)
        .or_else(|| text.strip_prefix(currency))
        .or_else(|| {
            if currency == "EUR" {
                text.strip_suffix('€').or_else(|| text.strip_prefix('€'))
            } else {
                None
            }
        })
        .unwrap_or(text);
    // Nur vollständige Tausendergruppen mit eindeutigem Dezimalkomma.
    static GROUPED: LazyLock<Regex> =
        LazyLock::new(|| Regex::new(r"^[0-9]{1,3}(?:\.[0-9]{3})+,[0-9]{1,2}$").unwrap());
    let text = text.trim();
    let normalized;
    let text = if text.contains('.') && GROUPED.is_match(text) {
        normalized = text.replace('.', "");
        &normalized
    } else {
        text
    };
    cents(text).filter(|n| *n <= 9_007_199_254_740_991)
}

// Fund-, Kauf- und Tauschdatum enthalten im alten Format oft auch die Quelle.
// Direkt zugewiesene Angaben haben Vorrang vor den daraus abgeleiteten Werten.
fn acquisition(f: &mut Fields, found: &str, bought: &str, traded: &str) -> bool {
    static YEAR: LazyLock<Regex> = LazyLock::new(|| Regex::new(r"\b(?:19|20)[0-9]{2}\b").unwrap());
    let lower = bought.to_lowercase();
    let (kind, source) = if lower.starts_with("fund") || lower.starts_with("eigenf") {
        ("Eigenfund", bought)
    } else if !bought.is_empty() {
        ("Kauf", bought)
    } else if !traded.is_empty() {
        ("Tausch", traded)
    } else if YEAR.is_match(found) {
        ("Eigenfund", found)
    } else {
        ("", "")
    };
    let mut valid = true;
    f.kind = match normalized(&f.kind).as_str() {
        "" => kind,
        "eigenfund" | "selfcollected" => "Eigenfund",
        "kauf" | "purchase" => "Kauf",
        "tausch" | "trade" => "Tausch",
        _ => {
            valid = false;
            ""
        }
    }
    .into();
    if f.year.is_empty() {
        f.year = YEAR.find(source).map(|m| m.as_str()).unwrap_or("").into();
    } else if f.year.len() != 4 || !f.year.bytes().all(|c| c.is_ascii_digit()) {
        f.year.clear();
        valid = false;
    }
    if f.source.is_empty() && kind != "Eigenfund" && !source.is_empty() {
        f.source = YEAR
            .replace(source, "")
            .replace("()", "")
            .trim_matches([' ', ','])
            .to_owned();
    }
    valid
}
