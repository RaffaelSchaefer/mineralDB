use anyhow::Result;
use crystal_journey::{catalog, files, Request, Store};
use rusqlite::Connection;
use serde_json::{json, Value};
use std::path::Path;
use tempfile::tempdir;

const SOURCE: &str = "https://www.wikidata.org/wiki/Q1549893";

fn collection(folder: &Path) -> Result<Store> {
    let mut store = Store::new(folder.into())?;
    for (n, place) in ["A", "A", "B", "C", "D"].into_iter().enumerate() {
        store.execute(Request::Save {
            label: None,
            custom_values: Default::default(),
            id: None,
            fields: catalog::Fields {
                mineral: "Quarz".into(),
                code: n.to_string(),
                place: place.into(),
                currency: "EUR".into(),
                ..Default::default()
            },
            confirmed: false,
            paths: vec![],
        })?;
    }
    Ok(store)
}

fn pin(id: i64, name: &str) -> Value {
    json!({"id":id, "name":name, "lat":48.4, "lon":8.2, "source":SOURCE, "kind":"mine"})
}

fn apply(store: &mut Store, locations: Vec<Value>) -> Result<Value> {
    store.execute(serde_json::from_value(json!({
        "action":"applyLocations", "locations":locations
    }))?)
}

#[test]
fn apply_only_fills_unchanged_unlocated_active_places() -> Result<()> {
    let dir = tempdir()?;
    let mut store = collection(dir.path())?;
    store.execute(Request::Locate {
        id: 2,
        lat: Some(0.0),
        lon: Some(1.0),
    })?;
    store.execute(Request::MoveToTrash { id: 5 })?;
    let result = apply(
        &mut store,
        vec![
            pin(1, "A"),
            pin(2, "B"),
            pin(3, "old"),
            pin(4, "D"),
            pin(5, "E"),
        ],
    )?;
    assert_eq!(result, json!({"saved":1,"skipped":4,"specimens":2}));
    store.execute(Request::Recover { id: 5 })?;
    let meta = store.execute(Request::Meta)?;
    let places = &meta["places"];
    assert_eq!(meta["undoLocations"], 1);
    assert_eq!(places[0]["lat"], 48.4);
    assert_eq!(places[0]["lon"], 8.2);
    assert_eq!(places[0]["locationSource"], SOURCE);
    assert_eq!(places[0]["locationKind"], "mine");
    assert_eq!(places[1]["lat"], 0.0);
    assert!(places[1]["locationSource"].is_null());
    assert!(places[2]["lat"].is_null());
    assert!(places[3]["lat"].is_null());
    Ok(())
}

#[test]
fn invalid_batches_and_sql_errors_leave_the_previous_batch_undoable() -> Result<()> {
    let dir = tempdir()?;
    let mut store = collection(dir.path())?;
    apply(&mut store, vec![pin(1, "A")])?;
    assert!(apply(&mut store, vec![]).is_err());
    assert!(apply(&mut store, vec![pin(2, "B"), pin(2, "B")]).is_err());
    for (key, value) in [
        ("lat", json!(-90.1)),
        ("lon", json!(181)),
        ("lat", Value::Null),
        ("source", json!("https://example.org/1")),
        ("kind", json!("anything")),
        ("name", json!(" ")),
    ] {
        let mut bad = pin(3, "C");
        bad[key] = value;
        assert!(apply(&mut store, vec![pin(2, "B"), bad]).is_err());
    }
    assert!(store
        .execute(Request::OpenLocationSource {
            url: "file:///test".into()
        })
        .is_err());
    let db = catalog::open(&dir.path().join("Mineralien.sqlite"))?;
    db.execute_batch(
        "CREATE TRIGGER fail_link BEFORE INSERT ON location_match WHEN NEW.place_id=3
         BEGIN SELECT RAISE(ABORT,'Schreibfehler'); END;",
    )?;
    assert!(apply(&mut store, vec![pin(2, "B"), pin(3, "C")]).is_err());
    let meta = store.execute(Request::Meta)?;
    assert_eq!(meta["undoLocations"], 1);
    assert!(meta["places"][1]["lat"].is_null());
    assert!(meta["places"][2]["lat"].is_null());
    assert_eq!(store.execute(Request::UndoLocations)?, 1);
    assert!(store.execute(Request::Meta)?["places"][0]["lat"].is_null());
    Ok(())
}

#[test]
fn undo_skips_manual_edits_and_prior_batches_even_after_restart_and_restore() -> Result<()> {
    let dir = tempdir()?;
    let live = dir.path().join("Mineralien.sqlite");
    let backup = dir.path().join("backup.sqlite");
    let mut store = collection(dir.path())?;
    apply(&mut store, vec![pin(1, "A")])?;
    let mut town = pin(3, "C");
    town["kind"] = json!("locality");
    let mut review = pin(4, "D");
    review["kind"] = json!("review");
    let pins = vec![pin(2, "B"), town, review];
    assert_eq!(apply(&mut store, pins.clone())?["saved"], 3);
    assert_eq!(apply(&mut store, pins)?["saved"], 0);
    assert_eq!(store.execute(Request::Meta)?["undoLocations"], 3);
    store.execute(Request::Locate {
        id: 2,
        lat: Some(51.0),
        lon: Some(11.0),
    })?;
    drop(store);
    let mut store = Store::new(dir.path().into())?;
    let meta = store.execute(Request::Meta)?;
    assert_eq!(meta["undoLocations"], 2);
    assert!(meta["places"][1]["locationSource"].is_null());
    assert_eq!(meta["places"][2]["locationKind"], "locality");
    assert_eq!(meta["places"][3]["locationKind"], "review");
    files::backup(&catalog::open(&live)?, &backup)?;
    assert_eq!(store.execute(Request::UndoLocations)?, 2);
    assert_eq!(store.execute(Request::UndoLocations)?, 0);
    let meta = store.execute(Request::Meta)?;
    assert_eq!(meta["undoLocations"], 0);
    assert_eq!(meta["places"][0]["locationSource"], SOURCE);
    assert_eq!(meta["places"][1]["lat"], 51.0);
    assert!(meta["places"][2]["lat"].is_null());
    assert!(meta["places"][2]["locationKind"].is_null());
    assert!(meta["places"][3]["lon"].is_null());
    drop(store);
    files::restore(&mut catalog::open(&live)?, &backup, dir.path())?;
    let mut restored = Store::new(dir.path().into())?;
    assert_eq!(restored.execute(Request::Meta)?["undoLocations"], 2);
    assert_eq!(restored.execute(Request::UndoLocations)?, 2);
    assert_eq!(restored.execute(Request::Meta)?["places"][1]["lon"], 11.0);
    Ok(())
}

#[test]
fn version_five_migration_preserves_manual_pins_and_atlas_links() -> Result<()> {
    let dir = tempdir()?;
    let live = dir.path().join("Mineralien.sqlite");
    let old = dir.path().join("old.sqlite");
    let db = Connection::open(&live)?;
    db.execute_batch(include_str!("../src/schema.sql"))?;
    db.execute_batch(include_str!("../src/trash.sql"))?;
    db.execute_batch(include_str!("../src/photo_settings.sql"))?;
    db.execute_batch(include_str!("../src/atlas.sql"))?;
    db.execute_batch(
        "INSERT INTO place(name,country,lat,lon,atlas_url)
         VALUES ('A','',46,7,'https://www.mineralienatlas.de/?l=123');",
    )?;
    files::backup(&db, &old)?;
    drop(db);
    let mut db = catalog::open(&live)?;
    let check = |db: &Connection| -> Result<()> {
        assert_eq!(catalog::meta(db)?["undoLocations"], 0);
        assert!(db.prepare(
            "SELECT 1 FROM place WHERE lat=46 AND lon=7 AND atlas_url='https://www.mineralienatlas.de/?l=123'",
        )?.exists([])?);
        Ok(())
    };
    check(&db)?;
    db.execute("UPDATE place SET lat=NULL,lon=NULL,atlas_url=NULL", [])?;
    files::restore(&mut db, &old, dir.path())?;
    check(&db)
}
