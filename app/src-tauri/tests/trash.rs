use anyhow::Result;
use calamine::{open_workbook, Reader, Xlsx};
use crystal_journey::{catalog::*, files, index, suggestions, trash, Request, Store};
use rusqlite::Connection;
use serde_json::json;
use std::fs;
use tempfile::tempdir;

fn sample(code: &str) -> Fields {
    Fields {
        code: code.into(),
        mineral: "Amethyst".into(),
        place: "Artigas, Uruguay".into(),
        form: "Kristall".into(),
        source: "Sammlerbörse".into(),
        currency: "EUR".into(),
        ..Fields::default()
    }
}

#[test]
fn trash_is_hidden_and_recovery_is_lossless() -> Result<()> {
    let dir = tempdir()?;
    let path = dir.path().join("Mineralien.sqlite");
    let file = dir.path().join("A1.jpg");
    fs::write(&file, b"photo")?;
    let mut db = open(&path)?;
    let id = save(
        &mut db,
        None,
        sample("A1"),
        false,
        &[file.to_string_lossy().into_owned()],
    )?;
    db.execute(
        "UPDATE specimen SET photo_ref=1, original=? WHERE id=1",
        [r#"{"Name":"Amethyst"}"#],
    )?;
    let before = detail(&db, id)?;
    let photo = before["photos"][0]["id"].as_i64().unwrap();
    drop(db);
    let mut store = Store::new(dir.path().into())?;
    store.execute(Request::MoveToTrash { id })?;
    assert!(store.execute(Request::MoveToTrash { id }).is_err());
    let entries = store.execute(Request::Trash)?;
    assert_eq!(entries[0]["id"], id);
    assert_eq!(entries[0]["place"], "Artigas, Uruguay");
    assert!(store.photo_path(photo).is_err());
    store.execute(Request::Unlink { id: photo })?;
    drop(store);
    let mut db = open(&path)?;
    let m = meta(&db)?;
    for key in ["count", "photos", "refs"] {
        assert_eq!(m[key], 0);
    }
    assert_eq!(m["trashed"], 1);
    assert_eq!(m["places"], json!([]));
    assert_eq!(m["minerals"], json!([]));
    let search = || Filter {
        q: "amethyst".into(),
        photos: true,
        ..Default::default()
    };
    assert!(find(&db, search())?.is_empty());
    assert!(find(&db, Filter::default())?.is_empty());
    assert!(rows(&db, vec![id])?.is_empty());
    assert!(detail(&db, id).is_err());
    assert!(save(&mut db, Some(id), sample("A2"), false, &[]).is_err());
    assert!(duplicate(&db, "A1", None)?.is_none());
    assert!(filter_values(&db, FilterField::Form, "")?.is_empty());
    assert!(
        suggestions::suggestions(&db, suggestions::Field::Source, None, Default::default())?
            .is_empty()
    );
    let path = dir.path().join("export.xlsx");
    files::export(&db, &path, &[id])?;
    let mut book: Xlsx<_> = open_workbook(path)?;
    assert_eq!(book.worksheet_range("Mineralien")?.height(), 1);
    let backup = dir.path().join("backup.sqlite");
    files::backup(&db, &backup)?;
    trash::recover(&db, id)?;
    files::restore(&mut db, &backup, dir.path())?;
    assert_eq!(trash::list(&db)?.len(), 1);
    drop(db);
    let mut store = Store::new(dir.path().into())?;
    store.execute(Request::Recover { id })?;
    assert!(store.execute(Request::Recover { id }).is_err());
    assert_eq!(store.execute(Request::Detail { id })?, before);
    assert_eq!(store.photo_path(photo)?, file);
    assert_eq!(
        store.execute(Request::Find { filter: search() })?,
        json!([id])
    );
    Ok(())
}

#[test]
fn expiry_is_three_calendar_months_and_purges_only_due_rows_on_open() -> Result<()> {
    let dir = tempdir()?;
    let file = dir.path().join("shared.jpg");
    fs::write(&file, b"original")?;
    let path = dir.path().join("live.sqlite");
    let mut db = open(&path)?;
    let mut add = |code| {
        save(
            &mut db,
            None,
            sample(code),
            false,
            &[file.to_string_lossy().into_owned()],
        )
    };
    let expired = add("A1")?;
    let recent = add("A2")?;
    let active = add("A3")?;
    trash::move_to_trash(&db, expired)?;
    trash::move_to_trash(&db, recent)?;
    assert_eq!(trash::purge_expired(&db)?, 0);
    let matches: bool = db.query_row("SELECT expires_at=unixepoch(deleted_at,'unixepoch','localtime','+3 months','floor','utc') FROM trash WHERE specimen_id=?", [recent], |r|r.get(0))?;
    assert!(matches);
    db.execute(
        "UPDATE trash SET expires_at=unixepoch() WHERE specimen_id=?",
        [expired],
    )?;
    assert!(trash::recover(&db, expired).is_err());
    drop(db);
    let db = open(&path)?;
    for (table, column) in [
        ("trash", "specimen_id"),
        ("photo", "specimen_id"),
        ("specimen", "id"),
        ("search", "rowid"),
    ] {
        assert!(!db
            .prepare(&format!("SELECT 1 FROM {table} WHERE {column}=?"))?
            .exists([expired])?);
    }
    assert_eq!(find(&db, Filter::default())?, vec![active]);
    trash::recover(&db, recent)?;
    assert_eq!(meta(&db)?["photos"], 2);
    assert_eq!(fs::read(file)?, b"original");
    Ok(())
}

#[test]
fn index_leaves_reserved_and_missing_photos_in_trash_untouched() -> Result<()> {
    let dir = tempdir()?;
    let mut db = open(&dir.path().join("live.sqlite"))?;
    let file = dir.path().join("A1.jpg");
    let missing = dir.path().join("missing.jpg");
    fs::write(&file, b"")?;
    fs::write(&missing, b"")?;
    let paths = [
        file.to_string_lossy().into_owned(),
        missing.to_string_lossy().into_owned(),
    ];
    let id = save(&mut db, None, sample("A1"), false, &paths)?;
    let second = save(&mut db, None, sample("A1"), true, &[])?;
    trash::move_to_trash(&db, id)?;
    fs::remove_file(missing)?;
    let (stats, _) = index::index(&mut db, dir.path())?;
    assert_eq!((stats.kept, stats.added, stats.removed), (1, 0, 0));
    assert_eq!(detail(&db, second)?["photos"], json!([]));
    trash::recover(&db, id)?;
    assert_eq!(detail(&db, id)?["photos"].as_array().unwrap().len(), 2);
    Ok(())
}

#[test]
fn version_two_databases_and_backups_migrate_with_their_search_index() -> Result<()> {
    let dir = tempdir()?;
    let original = dir.path().join("v2.sqlite");
    let mut db = Connection::open(&original)?;
    db.execute_batch(include_str!("../src/schema.sql"))?;
    let tx = db.transaction()?;
    let id = write(&tx, None, &sample("A1"), false, None)?;
    tx.commit()?;
    drop(db);
    let live = dir.path().join("live.sqlite");
    fs::copy(&original, &live)?;
    let mut db = open(&live)?;
    trash::move_to_trash(&db, id)?;
    files::restore(&mut db, &original, dir.path())?;
    assert!(trash::list(&db)?.is_empty());
    assert_eq!(
        find(
            &db,
            Filter {
                q: "amethyst".into(),
                ..Default::default()
            }
        )?,
        vec![id]
    );
    Ok(())
}
