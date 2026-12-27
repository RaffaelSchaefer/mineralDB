use rusqlite::{functions::FunctionFlags, Connection, Result};
use serde::Deserialize;
use serde_json::Value;
use std::collections::HashMap;
use unicode_normalization::{char::is_combining_mark, UnicodeNormalization};

/// Die gleiche lokale Namenstabelle versorgt die Karte und den Länderfilter.
#[derive(Deserialize)]
struct Labels {
    countries: Vec<Vec<Value>>,
    states: HashMap<String, Vec<Vec<Value>>>,
    regions: Vec<Vec<Value>>,
}

#[derive(Default)]
struct Names {
    countries: HashMap<String, String>,
    areas: HashMap<String, String>,
    regions: HashMap<String, String>,
}

fn key(name: &str) -> String {
    name.trim()
        .trim_end_matches('.')
        .to_lowercase()
        .replace('ß', "ss")
        .nfd()
        .filter(|c| !is_combining_mark(*c))
        .collect::<String>()
        .split('-')
        .map(str::trim)
        .collect::<Vec<_>>()
        .join("-")
}

impl Names {
    fn new() -> Self {
        let labels: Labels =
            serde_json::from_str(include_str!("../../src/mapLabels.json")).unwrap();
        let mut names = Self::default();
        // Name, Breitengrad, Längengrad, dann ggf. weitere Schreibweisen.
        for label in labels.countries {
            let country = label[0].as_str().unwrap();
            for alias in label.iter().filter_map(Value::as_str) {
                names.countries.insert(key(alias), country.to_owned());
            }
        }
        for (country, rows) in labels.states {
            for alias in rows.iter().flatten().filter_map(Value::as_str) {
                names.areas.insert(key(alias), country.clone());
            }
        }
        for region in labels.regions {
            let country = region[0].as_str().unwrap();
            for alias in region[1..].iter().filter_map(Value::as_str) {
                names.regions.insert(key(alias), country.to_owned());
            }
        }
        names
    }

    fn lookup(&self, place: &str) -> &str {
        let mut parts = place.rsplit([',', ';']).map(key).filter(|s| !s.is_empty());
        let Some(last) = parts.next() else { return "" };
        if let Some(country) = self.countries.get(&last) {
            return country;
        }
        // „New Mexico“ ist ein Bundesstaat, „Vancouver Island“ liegt nicht in Island.
        if let Some(country) = self.areas.get(&last) {
            return country;
        }
        if let Some((_, tail)) = last.rsplit_once(' ') {
            if tail != "island" {
                if let Some(country) = self.countries.get(tail) {
                    return country;
                }
            }
        }
        if let Some(country) = parts.find_map(|part| self.areas.get(&part)) {
            return country;
        }
        let text = key(place);
        text.split(|c: char| !c.is_alphabetic() && c != '-')
            .find_map(|word| self.regions.get(word))
            .or_else(|| {
                self.regions
                    .iter()
                    .find(|(region, _)| region.contains(' ') && text.contains(region.as_str()))
                    .map(|(_, country)| country)
            })
            .map_or("", String::as_str)
    }
}

/// Bestehende Länder haben Vorrang. Ergänzungen gelten nur für die Anzeige,
/// die Filterung und den Export, auch nach Wiederherstellung älterer Sicherungen.
pub fn register(db: &Connection) -> Result<()> {
    let names = Names::new();
    db.create_scalar_function(
        "country_from_name",
        1,
        FunctionFlags::SQLITE_UTF8
            | FunctionFlags::SQLITE_DETERMINISTIC
            | FunctionFlags::SQLITE_INNOCUOUS,
        move |ctx| Ok(names.lookup(ctx.get_raw(0).as_str()?).to_owned()),
    )?;
    db.execute_batch(
        "CREATE TEMP VIEW resolved_place AS
         SELECT id, name, lat, lon, atlas_url, coalesce(nullif(country,''),country_from_name(name)) AS country
         FROM main.place",
    )
}
