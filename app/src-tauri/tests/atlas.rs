use anyhow::Result;
use crystal_journey::{catalog, files, Request, Store};
use rusqlite::Connection;
use serde_json::json;
use tempfile::tempdir;

const SHORT: &str = "https://www.mineralienatlas.de/?l=40242";
const LONG: &str = "https://www.mineralienatlas.de/lexikon/index.php/Deutschland/Baden-W%C3%BCrttemberg/Grube%20Clara";

#[test]
fn links_belong_to_places_and_survive_restart_and_backup() -> Result<()> {
    let dir = tempdir()?;
    let path = dir.path().join("Mineralien.sqlite");
    let mut store = Store::new(dir.path().into())?;
    let mut add = |name: &str, place: &str| {
        store.execute(Request::Save {
            label: None,
            custom_values: Default::default(),
            id: None,
            fields: catalog::Fields {
                mineral: name.into(),
                place: place.into(),
                currency: "EUR".into(),
                ..Default::default()
            },
            confirmed: false,
            paths: vec![],
        })
    };
    let a = add("Fluorit", "Grube Clara")?;
    let b = add("Baryt", "Grube Clara")?;
    let c = add("Quarz", "Anderer Ort")?;
    let mut place = |id| store.execute(Request::Detail { id });
    let id = place(a.as_i64().unwrap())?["placeId"].as_i64().unwrap();
    assert_eq!(place(b.as_i64().unwrap())?["placeId"], id);
    let other = place(c.as_i64().unwrap())?["placeId"].as_i64().unwrap();
    let get = || Request::AtlasUrl { id };
    let set = |url| Request::SetAtlasUrl { id, url };
    assert!(store.execute(get())?.is_null());
    store.execute(Request::Locate {
        id,
        lat: Some(48.4),
        lon: Some(8.2),
    })?;
    let save = serde_json::from_value(json!({
        "action": "setAtlasUrl", "id": id, "url": " https://mineralienatlas.de/?l=40242 "
    }))?;
    assert_eq!(store.execute(save)?, SHORT);
    assert!(store.execute(Request::AtlasUrl { id: other })?.is_null());
    assert!(store
        .execute(Request::SetAtlasUrl {
            id: -1,
            url: Some(SHORT.into())
        })
        .is_err());
    drop(store);

    let mut store = Store::new(dir.path().into())?;
    assert_eq!(store.execute(get())?, SHORT);
    let raw = "https://www.mineralienatlas.de/lexikon/index.php/Deutschland/Baden-Württemberg/Grube Clara";
    assert_eq!(store.execute(set(Some(raw.into())))?, LONG);
    let backup = dir.path().join("v5.sqlite");
    files::backup(&catalog::open(&path)?, &backup)?;
    store.execute(set(None))?;
    assert!(store.execute(get())?.is_null());
    assert_eq!(store.execute(Request::Meta)?["places"][0]["lat"], 48.4);
    drop(store);
    let mut live = catalog::open(&path)?;
    files::restore(&mut live, &backup, dir.path())?;
    drop(live);
    let mut restored = Store::new(dir.path().into())?;
    assert_eq!(restored.execute(get())?, LONG);
    assert_eq!(restored.execute(Request::Meta)?["places"][0]["count"], 2);
    Ok(())
}

#[test]
fn invalid_links_do_not_replace_a_saved_link() -> Result<()> {
    let dir = tempdir()?;
    let mut store = Store::new(dir.path().into())?;
    let db = catalog::open(&dir.path().join("Mineralien.sqlite"))?;
    db.execute("INSERT INTO place(name,country) VALUES('Ort','')", [])?;
    let id = db.last_insert_rowid();
    let set = |s: &str| Request::SetAtlasUrl {
        id,
        url: Some(s.into()),
    };
    store.execute(set(SHORT))?;
    for bad in [
        "",
        "file:///tmp/privat",
        "javascript:alert(1)",
        "http://www.mineralienatlas.de/?l=40242",
        "https://www.mineralienatlas.de.example.org/?l=1",
        "https://www.mineralienatlas.de@example.org/?l=1",
        "https://user:pw@www.mineralienatlas.de/?l=1",
        "https://www.mineralienatlas.de:8844/?l=12",
        "https://www.mineralienatlas.de/",
        "https://www.mineralienatlas.de/?l=x",
        "https://www.mineralienatlas.de/?l=1&target=other",
        "https://www.mineralienatlas.de/lexikon/index.php/../../other",
        "https://www.mineralienatlas.de/lexikon/index.php/",
        "https://www.mineralienatlas.de/lexikon/index.php/Ort\nZusatz",
        "https://www.mineralienatlas.de/lexikon/index.php/Ort\u{1b}Zusatz",
    ] {
        assert!(store.execute(set(bad)).is_err(), "{bad}");
    }
    assert_eq!(store.execute(Request::AtlasUrl { id })?, SHORT);
    // Ein Link, der z. B. aus einer manipulierten Sicherung kommt, muss
    // beim Öffnen auch ohne vorherigen Schreibvorgang geprüft werden.
    assert!(store
        .execute(Request::OpenAtlas {
            url: "file:///tmp/datei".into()
        })
        .is_err());
    Ok(())
}

#[test]
fn version_four_database_and_restore_add_an_empty_link() -> Result<()> {
    let dir = tempdir()?;
    let old = dir.path().join("v4.sqlite");
    let db = Connection::open(&old)?;
    db.execute_batch(include_str!("../src/schema.sql"))?;
    db.execute_batch(include_str!("../src/trash.sql"))?;
    db.execute_batch(include_str!("../src/photo_settings.sql"))?;
    db.execute(
        "INSERT INTO place(name,country,lat,lon) VALUES ('Test','',51,10)",
        [],
    )?;
    drop(db);
    let path = dir.path().join("Mineralien.sqlite");
    std::fs::copy(&old, &path)?;
    let mut db = catalog::open(&path)?;
    let read = |db: &Connection| {
        db.query_row("SELECT lat,lon,atlas_url FROM place", [], |r| {
            Ok((
                r.get::<_, f64>(0)?,
                r.get::<_, f64>(1)?,
                r.get::<_, Option<String>>(2)?,
            ))
        })
    };
    assert_eq!(read(&db)?, (51., 10., None));
    db.execute("UPDATE place SET atlas_url=?", [SHORT])?;
    files::restore(&mut db, &old, dir.path())?;
    assert_eq!(read(&db)?, (51., 10., None));
    Ok(())
}
