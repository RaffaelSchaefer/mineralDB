use anyhow::Result;
use calamine::{open_workbook, Reader, Xlsx};
use crystal_journey::{catalog, files, Language, Request, Store};
use rusqlite::Connection;
use serde_json::{json, Value};
use std::path::{Path, PathBuf};
use tempfile::tempdir;

fn edit(key: &str, values: Value) -> Value {
    json!({
        "action": "saveMineralEdit", "key": key, "name": "Titanit",
        "values": values, "note": "Private Quelle"
    })
}

fn save(store: &mut Store, input: Value) -> Result<Value> {
    store.execute(serde_json::from_value(input)?)
}

fn edits(store: &mut Store) -> Result<Value> {
    Ok(store.execute(Request::Meta)?["mineralEdits"].take())
}

fn check(db: &Connection, expected: i64) -> Result<()> {
    assert_eq!(
        db.query_row("PRAGMA user_version", [], |r| r.get::<_, i64>(0))?,
        expected
    );
    assert_eq!(
        db.query_row("PRAGMA integrity_check", [], |r| r.get::<_, String>(0))?,
        "ok"
    );
    assert!(!db.prepare("PRAGMA foreign_key_check")?.exists([])?);
    Ok(())
}

fn automatic_backups(folder: &Path) -> Result<Vec<PathBuf>> {
    let mut files = Vec::new();
    for file in std::fs::read_dir(folder)? {
        let file = file?;
        if file
            .file_name()
            .to_string_lossy()
            .starts_with("Vor-Migration-")
        {
            files.push(file.path());
        }
    }
    Ok(files)
}

// Echte alte Schemata mit einer Stufe und Verweisen. Keine installierte App nötig.
fn old_collection(path: &Path, version: i64) -> Result<Connection> {
    let mut db = Connection::open(path)?;
    db.execute_batch(include_str!("../src/schema.sql"))?;
    if version == 1 {
        db.execute_batch("PRAGMA user_version=1")?;
    }
    for sql in [
        include_str!("../src/trash.sql"),
        include_str!("../src/photo_settings.sql"),
        include_str!("../src/atlas.sql"),
        include_str!("../src/locations.sql"),
        include_str!("../src/label_data.sql"),
        include_str!("../src/custom_fields.sql"),
        include_str!("../src/specimen_ids.sql"),
    ]
    .into_iter()
    .take((version - 2).max(0) as usize)
    {
        db.execute_batch(sql)?;
    }
    let tx = db.transaction()?;
    let id = catalog::write(
        &tx,
        None,
        &catalog::Fields {
            code: "M-2043".into(),
            mineral: "Sphen".into(),
            currency: "EUR".into(),
            ..Default::default()
        },
        false,
        None,
    )?;
    tx.commit()?;
    assert_eq!(id, 1);
    db.execute(
        "INSERT INTO photo(specimen_id,path) VALUES(1,'bild.jpg')",
        [],
    )?;
    if version >= 7 {
        db.execute(
            "INSERT INTO specimen_label(specimen_id,provenance) VALUES(1,'Muster')",
            [],
        )?;
    }
    if version >= 8 {
        db.execute_batch(
            "INSERT INTO custom_field(name,kind) VALUES('Fach','text');
            INSERT INTO custom_value VALUES(1,1,'B-42');
            INSERT INTO custom_search(rowid,terms) VALUES(1,'b-42');",
        )?;
    }
    check(&db, version)?;
    Ok(db)
}

#[test]
fn old_collections_get_one_original_backup_and_restore_without_touching_the_source() -> Result<()> {
    for version in 1..=9 {
        let dir = tempdir()?;
        let path = dir.path().join("Mineralien.sqlite");
        drop(old_collection(&path, version)?);
        assert!(catalog::open_read_only(&path).is_err());
        assert!(automatic_backups(dir.path())?.is_empty());
        let mut db = catalog::open(&path)?;
        check(&db, 10)?;
        let before = catalog::detail(&db, 1)?;
        assert_eq!(before["fields"]["mineral"], "Sphen");
        assert_eq!(before["photos"][0]["path"], "bild.jpg");
        if version >= 7 {
            assert_eq!(before["label"]["provenance"], "Muster");
        }
        if version >= 8 {
            assert_eq!(before["customValues"]["1"], "B-42");
        }
        let backups = automatic_backups(dir.path())?;
        assert_eq!(backups.len(), 1);
        assert!(backups[0]
            .file_name()
            .unwrap()
            .to_string_lossy()
            .starts_with(&format!("Vor-Migration-v{version}-")));
        db.execute("UPDATE specimen SET mineral='Anders'", [])?;
        files::restore(&mut db, &backups[0], dir.path())?;
        check(&db, 10)?;
        assert_eq!(catalog::detail(&db, 1)?, before);
        drop(db);
        // Die frühere App braucht die ursprüngliche Schemaversion.
        let original = Connection::open(&backups[0])?;
        check(&original, version)?;
        assert!(!original.table_exists(None, "mineral_edit")?);
        assert!(original
            .prepare("SELECT 1 FROM specimen WHERE id=1 AND mineral='Sphen'")?
            .exists([])?);
        let mut store = Store::new(dir.path().into())?;
        assert_eq!(edits(&mut store)?, json!({}));
        assert_eq!(automatic_backups(dir.path())?, backups);
    }
    Ok(())
}

#[test]
fn v9_upgrade_and_backup_include_committed_wal_data_and_preserve_ids() -> Result<()> {
    let dir = tempdir()?;
    let path = dir.path().join("Mineralien.sqlite");
    let writer = old_collection(&path, 9)?;
    // Eine reine Dateikopie würde die letzten Änderungen im WAL verlieren.
    writer.execute_batch(
        "PRAGMA journal_mode=WAL;
         PRAGMA wal_autocheckpoint=0;
         INSERT INTO place(id,name,country,lat,lon) VALUES(3,'Eifel','DE',50.3,7.2);
         UPDATE specimen SET place_id=3,original='{}' WHERE id=1;
         UPDATE photo SET favorite=1;
         INSERT INTO label_queue VALUES(1,1);
         INSERT INTO label_library VALUES(1,'{\"version\":1,\"templates\":[]}');
         INSERT INTO specimen SELECT 41,'Alt',sort_key,mineral,place_id,form,companions,kind,source,
             year,price,cents,currency,photo_ref,original FROM specimen WHERE id=1;
         INSERT INTO trash VALUES(41,unixepoch(),unixepoch()+3600);
         UPDATE sqlite_sequence SET seq=70 WHERE name='specimen';",
    )?;
    let mut db = catalog::open(&path)?;
    let backups = automatic_backups(dir.path())?;
    assert_eq!(backups.len(), 1);
    let backup = Connection::open(&backups[0])?;
    check(&backup, 9)?;
    check(&db, 10)?;
    for collection in [&db, &backup] {
        assert!(collection
            .prepare(
                "SELECT 1 FROM specimen s JOIN place p ON s.place_id=p.id
             JOIN photo f ON f.specimen_id=s.id JOIN label_queue l ON l.specimen_id=s.id
             JOIN custom_value v ON v.specimen_id=s.id
             WHERE s.id=1 AND p.name='Eifel' AND p.lat=50.3 AND f.favorite=1 AND v.value='B-42'",
            )?
            .exists([])?);
        assert!(collection
            .prepare("SELECT 1 FROM label_library WHERE id=1")?
            .exists([])?);
        assert!(collection
            .prepare("SELECT 1 FROM trash WHERE specimen_id=41")?
            .exists([])?);
    }
    let next = catalog::save(
        &mut db,
        None,
        catalog::Fields {
            code: "M-2044".into(),
            mineral: "Titanit".into(),
            currency: "EUR".into(),
            ..Default::default()
        },
        false,
        &[],
    )?;
    assert_eq!(next, 71);
    Ok(())
}

#[test]
fn unexpected_databases_are_not_initialized_or_promoted_to_the_current_version() -> Result<()> {
    let dir = tempdir()?;
    for version in [0, 9, 11] {
        let path = dir.path().join(format!("unexpected-{version}.sqlite"));
        let db = old_collection(&path, 9)?;
        db.execute_batch("DROP INDEX custom_value_by_field")?;
        db.pragma_update(None, "user_version", version)?;
        drop(db);
        assert!(catalog::open(&path).is_err());
        let db = Connection::open(&path)?;
        check(&db, version)?;
        assert!(!db.table_exists(None, "mineral_edit")?);
        assert!(db
            .prepare("SELECT 1 FROM custom_value WHERE value='B-42'")?
            .exists([])?);
    }
    Ok(())
}

#[test]
fn conflicts_in_the_last_migration_leave_the_original_schema_and_data_intact() -> Result<()> {
    for version in [1, 7, 8, 9] {
        let dir = tempdir()?;
        let path = dir.path().join("Mineralien.sqlite");
        let orig = old_collection(&path, version)?;
        orig.execute_batch("CREATE TABLE mineral_edit(conflict TEXT)")?;
        drop(orig);
        assert!(catalog::open(&path).is_err());
        let db = Connection::open(&path)?;
        check(&db, version)?;
        assert_eq!(db.table_exists(None, "custom_field")?, version >= 8);
        assert_eq!(db.table_exists(None, "trash")?, version >= 3);
        assert!(db
            .prepare("SELECT 1 FROM photo WHERE specimen_id=1")?
            .exists([])?);
        assert!(db
            .prepare("SELECT 1 FROM specimen WHERE id=1 AND mineral='Sphen'")?
            .exists([])?);
        db.execute("DROP TABLE mineral_edit", [])?;
        drop(db);
        check(&catalog::open(&path)?, 10)?;
    }
    Ok(())
}

#[test]
fn backup_validated_and_upgraded_before_replacing_the_live_database() -> Result<()> {
    let dir = tempdir()?;
    let path = dir.path().join("Mineralien.sqlite");
    let mut store = Store::new(dir.path().into())?;
    save(&mut store, edit("Q377280", json!({"density":"3,42"})))?;
    let before = edits(&mut store)?;
    let bad = dir.path().join("bad.sqlite");
    let source = old_collection(&bad, 1)?;
    // Valides Schema und intakte Seiten, aber beim Neuaufbau des Suchindex
    // kann der Mineralname nicht als UTF-8 gelesen werden.
    source.execute("UPDATE specimen SET mineral=CAST(x'ff' AS TEXT)", [])?;
    check(&source, 1)?;
    let mut db = catalog::open(&path)?;
    assert!(files::restore(&mut db, &bad, dir.path()).is_err());
    check(&source, 1)?;
    let malformed = dir.path().join("malformed.sqlite");
    let other = catalog::open(&malformed)?;
    other.execute("INSERT INTO mineral_edit VALUES('Q123','{}')", [])?;
    assert!(files::restore(&mut db, &malformed, dir.path()).is_err());
    other.execute_batch("DROP TABLE mineral_edit")?;
    assert!(files::restore(&mut db, &malformed, dir.path()).is_err());
    check(&db, 10)?;
    assert_eq!(edits(&mut store)?, before);
    assert!(automatic_backups(dir.path())?.is_empty());
    Ok(())
}

#[test]
fn failed_final_restore_keeps_the_collection_and_reports_the_safety_copy() -> Result<()> {
    let dir = tempdir()?;
    let path = dir.path().join("Mineralien.sqlite");
    let mut store = Store::new(dir.path().into())?;
    save(&mut store, edit("Q377280", json!({"density":"3,42"})))?;
    let before = edits(&mut store)?;
    let source = dir.path().join("source.sqlite");
    drop(old_collection(&source, 9)?);
    let mut read_only = catalog::open_read_only(&path)?;
    let error = files::restore(&mut read_only, &source, dir.path()).unwrap_err();
    let safety = std::fs::read_dir(dir.path())?
        .flatten()
        .find(|entry| {
            entry
                .file_name()
                .to_string_lossy()
                .starts_with("Vor-Wiederherstellung-")
        })
        .expect("safety copy")
        .path();
    assert!(error.to_string().contains(&*safety.to_string_lossy()));
    assert_eq!(edits(&mut store)?, before);
    let backup = Connection::open(safety)?;
    check(&backup, 10)?;
    assert!(backup
        .prepare("SELECT 1 FROM mineral_edit WHERE key='Q377280'")?
        .exists([])?);
    Ok(())
}

#[test]
fn local_edits_survive_restart_and_backup_without_modifying_a_specimen_or_public_rows() -> Result<()>
{
    let dir = tempdir()?;
    let path = dir.path().join("Mineralien.sqlite");
    drop(old_collection(&path, 9)?);
    let mut store = Store::new(dir.path().into())?;
    let before = store.execute(Request::Detail { id: 1 })?;
    let labels = store.execute(Request::LabelRows { ids: vec![1] })?;
    let values = json!({"formula":"CaTiSiO₅","mohs":"5,5–6","density":"3,42","system":"monoklin",
        "strunz":"9.AG.15","lapis":"VIII/B.12-010","dana":"52.04.03.01"});
    assert_eq!(
        save(&mut store, edit("Q377280", values.clone()))?,
        Value::Null
    );
    let mut local = edit("name:fluorapophyllit", json!({"mohs":"4,5"}));
    local["name"] = json!("Fluorapophyllit");
    save(&mut store, local)?;
    let expected = edits(&mut store)?;
    assert_eq!(
        expected["Q377280"],
        json!({"name":"Titanit","values":values,"note":"Private Quelle"})
    );
    assert_eq!(
        expected["name:fluorapophyllit"]["values"],
        json!({"mohs":"4,5"})
    );
    drop(store);
    let mut store = Store::new(dir.path().into())?;
    assert_eq!(edits(&mut store)?, expected);
    assert_eq!(store.execute(Request::Detail { id: 1 })?, before);
    assert_eq!(store.execute(Request::LabelRows { ids: vec![1] })?, labels);
    let mut db = catalog::open(&path)?;
    assert!(catalog::meta(&db)?.get("mineralEdits").is_none());
    let export = dir.path().join("export.xlsx");
    files::export(&db, &export, &[1])?;
    let mut book: Xlsx<_> = open_workbook(export)?;
    let table = book.worksheet_range("Mineralien")?;
    for cell in table.rows().flatten() {
        assert!(!matches!(
            cell.to_string().as_str(),
            "CaTiSiO₅" | "Private Quelle"
        ));
    }

    let saved = dir.path().join("copy.sqlite");
    files::backup(&db, &saved)?;
    save(&mut store, edit("Q377280", json!({"mohs":"6"})))?;
    assert_eq!(edits(&mut store)?["Q377280"]["values"], json!({"mohs":"6"}));
    save(&mut store, edit("Q377280", json!({})))?;
    assert!(edits(&mut store)?.get("Q377280").is_none());
    assert!(edits(&mut store)?.get("name:fluorapophyllit").is_some());
    files::restore(&mut db, &saved, dir.path())?;
    check(&db, 10)?;
    assert_eq!(edits(&mut store)?, expected);
    assert_eq!(store.execute(Request::Detail { id: 1 })?, before);
    Ok(())
}

#[test]
fn assigning_a_name_never_overwrites_an_existing_species_edit() -> Result<()> {
    let dir = tempdir()?;
    let mut store = Store::new(dir.path().into())?;
    save(&mut store, edit("name:titanit", json!({"mohs":"6"})))?;
    save(&mut store, edit("Q377280", json!({"density":"3,42"})))?;
    let before = edits(&mut store)?;
    let mut transfer = edit("Q377280", json!({"mohs":"6"}));
    transfer["fromKey"] = json!("name:titanit");
    assert!(save(&mut store, transfer.clone()).is_err());
    assert_eq!(edits(&mut store)?, before);
    save(&mut store, edit("Q377280", json!({})))?;
    save(&mut store, transfer.clone())?;
    assert_eq!(edits(&mut store)?["Q377280"], before["name:titanit"]);
    assert!(edits(&mut store)?.get("name:titanit").is_none());
    save(&mut store, edit("Q377280", json!({})))?;
    assert!(save(&mut store, transfer).is_err());
    assert_eq!(edits(&mut store)?, json!({}));
    assert!(automatic_backups(dir.path())?.is_empty());
    Ok(())
}

#[test]
fn malformed_edits_do_not_replace_saved_values() -> Result<()> {
    let dir = tempdir()?;
    let mut store = Store::new(dir.path().into())?;
    let key = "Q377280";
    save(&mut store, edit(key, json!({"density":"3,42"})))?;
    let before = edits(&mut store)?;
    for invalid in [
        json!({"mohs":"10,5"}),
        json!({"mohs":"6–5"}),
        json!({"mohs":"5.6"}),
        json!({"density":"0"}),
        json!({"density":"NaN"}),
        json!({"formula":" "}),
        json!({"formula":"x".repeat(513)}),
        json!({"lapis":"x".repeat(101)}),
        json!({"system":"cubic"}),
        json!({"atoms":"5"}),
        json!({"formula":"a\0b"}),
        json!({"__proto__":"bad"}),
    ] {
        let request = serde_json::from_value(edit(key, invalid))?;
        let error = store.execute_in(request, Language::En).unwrap_err();
        assert!(error.to_string().contains("mineral properties"));
    }
    for bad in ["name:", "abc", "Q-1", "__proto__", "name: B"] {
        assert!(save(&mut store, edit(bad, json!({"mohs":"5"}))).is_err());
    }
    let mut long = edit(key, json!({"mohs":"6"}));
    long["note"] = json!("x".repeat(1001));
    assert!(save(&mut store, long).is_err());
    assert_eq!(edits(&mut store)?, before);
    Ok(())
}
