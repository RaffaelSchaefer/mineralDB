use anyhow::Result;
use crystal_journey::{catalog, files, label_data, Request, Store};
use rusqlite::Connection;
use serde_json::{json, Value};
use tempfile::tempdir;

fn run(store: &mut Store, request: Value) -> Result<Value> {
    store.execute(serde_json::from_value(request)?)
}

fn add(store: &mut Store, code: &str, label: Value) -> Result<Value> {
    let fields = catalog::Fields {
        code: code.into(),
        mineral: "Fluorit".into(),
        form: "Würfel".into(),
        source: "Privatarchiv".into(),
        cents: Some(9999),
        currency: "EUR".into(),
        ..Default::default()
    };
    run(
        store,
        json!({"action":"save", "fields":fields,"confirmed":false,"paths":[], "label":label}),
    )
}

#[test]
fn the_queue_is_ordered_deduplicated_and_independent_of_box_sizes() -> Result<()> {
    let dir = tempdir()?;
    let mut store = Store::new(dir.path().into())?;
    for code in ["1", "2", "3"] {
        add(&mut store, code, Value::Null)?;
    }
    assert_eq!(store.execute(Request::LabelQueue)?, json!([]));
    let change = |ids, remove| json!({"action":"changeLabelQueue","ids":ids,"remove":remove});
    assert_eq!(run(&mut store, change(json!([3, 1, 1]), false))?, 2);
    assert_eq!(run(&mut store, change(json!([1, 2]), false))?, 1);
    let s = json!({"width":25.5,"height":30});
    let assign = |ids, size| json!({"action":"assignLabelSize","ids":ids,"size":size});
    run(&mut store, assign(json!([1, 2]), s.clone()))?;
    run(&mut store, change(json!([1]), true))?;
    drop(store);
    let mut store = Store::new(dir.path().into())?;
    run(&mut store, change(json!([1]), false))?;
    assert_eq!(
        store.execute(Request::LabelQueue)?,
        json!([
            {"id":3,"code":"3","mineral":"Fluorit","size":null},
            {"id":2,"code":"2","mineral":"Fluorit","size":{"width":25.5,"height":30.0}},
            {"id":1,"code":"1","mineral":"Fluorit","size":{"width":25.5,"height":30.0}}
        ])
    );
    run(&mut store, assign(json!([1, 2]), Value::Null))?;
    assert!(store.execute(Request::Detail { id: 2 })?["label"].is_null());
    Ok(())
}

#[test]
fn specimen_save_is_atomic_and_label_rows_are_public_only() -> Result<()> {
    let dir = tempdir()?;
    let mut store = Store::new(dir.path().into())?;
    let invalid = json!({"size":{"width":0,"height":30},"provenance":"Fehler", "enqueue":true});
    assert!(add(&mut store, "A", invalid).is_err());
    assert_eq!(store.execute(Request::Meta)?["count"], 0);
    let label = json!({"size":{"width":40.0,"height":30.0},"provenance":"ex. coll. Muster", "enqueue":true});
    let id = add(&mut store, "A", label)?.as_i64().unwrap();
    add(&mut store, "B", Value::Null)?;
    let rows = store.execute(Request::LabelRows { ids: vec![id] })?;
    assert_eq!(rows[0]["provenance"], "ex. coll. Muster");
    for key in [
        "source", "price", "currency", "cents", "kind", "original", "photos",
    ] {
        assert!(rows[0].get(key).is_none());
    }
    assert!(!rows.to_string().contains("Privatarchiv"));
    let before = store.execute(Request::LabelQueue)?;
    assert_eq!(before[0]["id"], id);
    assert!(!before.to_string().contains("Privatarchiv"));
    assert!(!before.to_string().contains("Muster"));
    assert!(run(
        &mut store,
        json!({"action":"assignLabelSize","ids":[id,90],"size":null})
    )
    .is_err());
    assert!(run(
        &mut store,
        json!({"action":"assignLabelSize","ids":[id],"size":{"width":5081,"height":1}})
    )
    .is_err());
    assert!(run(
        &mut store,
        json!({"action":"changeLabelQueue","ids":[2,90],"remove":false})
    )
    .is_err());
    assert_eq!(store.execute(Request::LabelQueue)?, before);
    store.execute(Request::MoveToTrash { id })?;
    assert_eq!(store.execute(Request::LabelQueue)?, json!([]));
    assert_eq!(
        store.execute(Request::LabelRows { ids: vec![id] })?,
        json!([])
    );
    store.execute(Request::Recover { id })?;
    assert_eq!(store.execute(Request::LabelQueue)?, json!([]));
    assert_eq!(
        store.execute(Request::Detail { id })?["label"]["size"],
        before[0]["size"]
    );
    run(
        &mut store,
        json!({"action":"assignLabelSize","ids":[id],"size":null}),
    )?;
    assert_eq!(
        store.execute(Request::Detail { id })?["label"]["provenance"],
        "ex. coll. Muster"
    );
    Ok(())
}

#[test]
fn library_migration_and_backups_keep_collection_data_together() -> Result<()> {
    let dir = tempdir()?;
    let path = dir.path().join("Mineralien.sqlite");
    let mut store = Store::new(dir.path().into())?;
    let doc =
        json!({"version":1,"favorite":"saved:A","templates":[{"name":"A","design":{"items":[]}}]});
    let migrate = |document| Request::StoreLabelLibrary {
        document,
        migrate: true,
    };
    assert_eq!(store.execute(migrate(doc.clone()))?, true);
    assert_eq!(
        store.execute(migrate(json!({"version":1,"templates":[],"favorite":"B"})))?,
        false
    );
    assert_eq!(store.execute(Request::LabelLibrary)?, doc);
    assert!(store.execute(migrate(json!({}))).is_err());
    add(
        &mut store,
        "A",
        json!({"provenance":"Muster","enqueue":true}),
    )?;
    let queue = store.execute(Request::LabelQueue)?;
    drop(store);
    let backup = dir.path().join("backup.sqlite");
    files::backup(&catalog::open(&path)?, &backup)?;
    let mut other = catalog::open(&dir.path().join("new.sqlite"))?;
    files::restore(&mut other, &backup, dir.path())?;
    assert_eq!(label_data::library(&other)?, doc);
    assert_eq!(label_data::queue(&other)?, queue);
    assert_eq!(label_data::detail(&other, 1)?["provenance"], "Muster");
    let old = dir.path().join("v6.sqlite");
    let mut v6 = Connection::open(&old)?;
    for sql in [
        include_str!("../src/schema.sql"),
        include_str!("../src/trash.sql"),
        include_str!("../src/photo_settings.sql"),
        include_str!("../src/atlas.sql"),
        include_str!("../src/locations.sql"),
    ] {
        v6.execute_batch(sql)?;
    }
    let id = catalog::save(
        &mut v6,
        None,
        catalog::Fields {
            code: "V6-17".into(),
            mineral: "Quarz".into(),
            form: "ex coll. nur in der Ausprägung".into(),
            source: "Privatarchiv".into(),
            currency: "EUR".into(),
            ..Default::default()
        },
        false,
        &[],
    )?;
    assert_eq!(
        v6.query_row("PRAGMA user_version", [], |r| r.get::<_, u32>(0))?,
        6
    );
    drop(v6);
    let safety = files::restore(&mut other, &old, dir.path())?;
    assert_eq!(
        other.query_row("PRAGMA user_version", [], |r| r.get::<_, u32>(0))?,
        10
    );
    let restored = label_data::rows(&other, &[id])?;
    assert_eq!(restored[0]["code"], "V6-17");
    assert_eq!(restored[0]["mineral"], "Quarz");
    assert_eq!(restored[0]["provenance"], "");
    assert!(label_data::detail(&other, id)?.is_null());
    assert!(label_data::library(&other)?.is_null());
    assert_eq!(label_data::queue(&other)?, json!([]));
    let previous = catalog::open(&safety)?;
    assert_eq!(label_data::library(&previous)?, doc);
    assert_eq!(label_data::queue(&previous)?, queue);
    assert_eq!(label_data::detail(&previous, 1)?["provenance"], "Muster");
    assert_eq!(label_data::change_queue(&mut other, &[id], false)?, 1);
    assert_eq!(label_data::queue(&other)?[0]["id"], id);
    Ok(())
}

#[test]
fn export_preserves_json_unicode_and_never_replaces_files() -> Result<()> {
    let dir = tempdir()?;
    let design = json!({"version":1,"template":{"name":"Würfel · 蛍石","items":["{Nummer}"]}});
    for (name, expected) in [
        ("Dose", "Dose.json"),
        ("Sammlung.JSON", "Sammlung.JSON"),
        ("Vitrine.txt", "Vitrine.txt.json"),
    ] {
        let path = files::save_design(dir.path().join(name), &design)?;
        assert_eq!(path, dir.path().join(expected));
        assert!(files::save_design(path.clone(), &json!({})).is_err());
        let stored: Value = serde_json::from_slice(&std::fs::read(path)?)?;
        assert_eq!(stored, design);
    }
    Ok(())
}

#[test]
fn a_save_without_the_label_feature_keeps_existing_label_data() -> Result<()> {
    let dir = tempdir()?;
    let mut store = Store::new(dir.path().into())?;
    let existing = json!({"size":{"width":27.5,"height":31.0},"provenance":"Anna","enqueue":true});
    let id = add(&mut store, "A", existing)?.as_i64().unwrap();
    let before = store.execute(Request::Detail { id })?;
    let mut fields = before["fields"].clone();
    fields["mineral"] = json!("Calcit");
    run(
        &mut store,
        json!({"action":"save","id":id,"fields":fields,"confirmed":false,"paths":[]}),
    )?;
    let after = store.execute(Request::Detail { id })?;
    assert_eq!(after["fields"]["mineral"], "Calcit");
    assert_eq!(after["label"], before["label"]);
    assert_eq!(
        store.execute(Request::LabelQueue)?[0]["size"],
        before["label"]["size"]
    );
    Ok(())
}
