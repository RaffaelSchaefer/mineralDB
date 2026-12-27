use anyhow::{ensure, Context, Result};
use regex::Regex;
use rusqlite::{params, Connection, OptionalExtension};
use serde::Deserialize;
use serde_json::{json, Value};
use std::{collections::HashSet, sync::LazyLock};

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Location {
    id: i64,
    name: String,
    lat: f64,
    lon: f64,
    source: String,
    kind: String,
}

pub fn valid(lat: f64, lon: f64) -> bool {
    (-90.0..=90.0).contains(&lat) && (-180.0..=180.0).contains(&lon)
}

/// Eine bewusste Korrektur löst über clear_location_match auch die automatische Zuordnung.
pub fn locate(db: &Connection, id: i64, lat: Option<f64>, lon: Option<f64>) -> Result<()> {
    ensure!(
        (lat.is_none() && lon.is_none()) || lat.zip(lon).is_some_and(|(a, b)| valid(a, b)),
        "Ungültige Koordinaten."
    );
    ensure!(
        db.execute(
            "UPDATE place SET lat=?,lon=? WHERE id=?",
            params![lat, lon, id]
        )? == 1,
        "Fundort nicht gefunden."
    );
    Ok(())
}

pub fn check_source(url: &str) -> Result<()> {
    // Nur die kanonischen Objekt-URLs der drei Quellen. Auch nach dem
    // Einspielen einer Sicherung vor jedem externen Öffnen prüfen.
    static SOURCE: LazyLock<Regex> = LazyLock::new(|| {
        Regex::new(
            r"\Ahttps://www\.(?:wikidata\.org/wiki/Q|geonames\.org/|openstreetmap\.org/(?:node|way|relation)/)[1-9][0-9]{0,18}\z",
        )
        .unwrap()
    });
    ensure!(SOURCE.is_match(url), "Ungültiger Link zur Ortsquelle.");
    Ok(())
}

pub fn open(url: &str) -> Result<()> {
    check_source(url)?;
    tauri_plugin_opener::open_url(url, None::<&str>)
        .context("Die Ortsquelle konnte nicht im Standardbrowser geöffnet werden.")
}

pub fn apply(db: &mut Connection, locations: &[Location]) -> Result<Value> {
    ensure!(
        !locations.is_empty(),
        "Bitte mindestens einen Fundort auswählen."
    );
    let mut ids = HashSet::new();
    for location in locations {
        ensure!(
            location.id > 0
                && !location.name.trim().is_empty()
                && ids.insert(location.id)
                && valid(location.lat, location.lon)
                && matches!(location.kind.as_str(), "mine" | "locality" | "review"),
            "Ungültiger oder doppelter Fundortvorschlag."
        );
        check_source(&location.source)?;
    }

    let tx = db.transaction()?;
    let mut saved = 0;
    let mut specimens = 0;
    {
        // Seit der Vorschau können Positionen geändert oder die letzten
        // zugehörigen Stufen in den Papierkorb verschoben worden sein.
        let mut update = tx.prepare(
            "UPDATE place SET lat=?1,lon=?2
             WHERE id=?3 AND name=?4 AND lat IS NULL AND lon IS NULL
             AND EXISTS (SELECT 1 FROM active_specimen WHERE place_id=?3)
             RETURNING (SELECT count(*) FROM active_specimen WHERE place_id=?3)",
        )?;
        let mut link = tx
            .prepare("INSERT INTO location_match(place_id,source,kind,undoable) VALUES(?,?,?,1)")?;
        for item in locations {
            let count = update
                .query_row(params![item.lat, item.lon, item.id, item.name], |r| {
                    r.get::<_, i64>(0)
                })
                .optional()?;
            if let Some(count) = count {
                // Ein komplett übersprungener Lauf lässt die letzte Übernahme bestehen.
                if saved == 0 {
                    tx.execute("UPDATE location_match SET undoable=0 WHERE undoable=1", [])?;
                }
                link.execute(params![item.id, item.source, item.kind])?;
                saved += 1;
                specimens += count;
            }
        }
    }
    tx.commit()?;
    Ok(json!({"saved":saved,"skipped":locations.len()-saved,"specimens":specimens}))
}

pub fn undo(db: &Connection) -> Result<usize> {
    // Manuelle Änderungen und das Rückgängigmachen selbst entfernen die
    // Verknüpfung über clear_location_match in derselben SQL-Anweisung.
    Ok(db.execute(
        "UPDATE place SET lat=NULL,lon=NULL
         WHERE id IN (SELECT place_id FROM location_match WHERE undoable=1)",
        [],
    )?)
}

#[test]
fn source_links_are_limited_to_canonical_public_objects() {
    for url in [
        "https://www.wikidata.org/wiki/Q1549893",
        "https://www.geonames.org/123",
        "https://www.openstreetmap.org/node/1",
        "https://www.openstreetmap.org/way/2",
        "https://www.openstreetmap.org/relation/3",
    ] {
        assert!(check_source(url).is_ok(), "{url}");
    }
    for url in [
        "file:///tmp/privat",
        "https://www.wikidata.org/wiki/Q123?next=1",
        "http://www.wikidata.org/wiki/Q123",
        "https://user@www.wikidata.org/wiki/Q123",
        "https://www.wikidata.org/wiki/Q123\n",
        "https://www.geonames.org/0",
        "https://www.geonames.org/1/../2",
        "https://www.openstreetmap.org.evil.org/node/1",
        "https://www.openstreetmap.org/user/123",
        "https://www.openstreetmap.org/node/123#hello",
        "https://www.openstreetmap.org/node/1%00",
    ] {
        assert!(check_source(url).is_err(), "{url}");
    }
}
