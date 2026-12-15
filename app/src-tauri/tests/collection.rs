use anyhow::Result;
use mineraliensammlung::{catalog::*, files, import};
use std::path::Path;
use tempfile::tempdir;

fn specimen(code: &str) -> Fields {
    Fields {
        mineral: "Fluorit".into(),
        code: code.into(),
        currency: "EUR".into(),
        place: "Menzenschwand, Schwarzwald".into(),
        cents: Some(357),
        ..Default::default()
    }
}
#[test]
fn catalog_order_and_confirmation() -> Result<()> {
    let mut db = open(Path::new(":memory:"))?;
    let a = save(&mut db, None, specimen("Mz-10"), false, &[])?;
    let b = save(&mut db, None, specimen("Mz-2"), false, &[])?;
    assert_eq!(find(&db, Filter::default())?, vec![b, a]);
    assert!(save(&mut db, None, specimen(" mz-2 "), false, &[]).is_err());
    let c = save(&mut db, None, specimen("Mz-2"), true, &[])?;
    save(&mut db, Some(b), specimen("Mz-2"), false, &[])?;
    assert!(save(&mut db, Some(b), specimen("Mz-10"), false, &[]).is_err());
    let mut change = specimen("Mz-12");
    change.mineral = "Hämatit".into();
    save(&mut db, Some(b), change, false, &[])?;
    for (q, expected) in [
        ("Fluo Mz", vec![c, a]),
        ("Mz-2", vec![c]),
        ("Äma", vec![b]),
        ("HÄ", vec![b]),
        ("xx\" %", vec![]),
    ] {
        assert_eq!(
            find(
                &db,
                Filter {
                    q: q.into(),
                    ..Default::default()
                }
            )?,
            expected
        )
    }
    assert_eq!(meta(&db)?["count"], 3);
    Ok(())
}

#[test]
fn backup_export_and_restore() -> Result<()> {
    let dir = tempdir()?;
    let mut db = open(&dir.path().join("live.sqlite"))?;
    let a = save(&mut db, None, specimen("M1"), false, &[])?;
    let backup = dir.path().join("test.sqlite");
    files::backup(&db, &backup)?;
    assert!(files::backup(&db, &backup).is_err());
    save(&mut db, None, specimen("M2"), false, &[])?;
    let bad = dir.path().join("bad.sqlite");
    std::fs::write(&bad, b"invalid")?;
    assert!(files::restore(&mut db, &bad, dir.path()).is_err());
    assert_eq!(meta(&db)?["count"], 2);
    let safety = files::restore(&mut db, &backup, dir.path())?;
    assert_eq!(meta(&open(&safety)?)?["count"], 2);
    assert_eq!(meta(&db)?["count"], 1);
    let csv = dir.path().join("export.csv");
    files::export(&db, &csv, &[a])?;
    assert!(std::fs::read_to_string(csv)?.contains("3,57;EUR"));
    Ok(())
}

#[test]
fn legacy_import_is_atomic() -> Result<()> {
    let dir = tempdir()?;
    let mut db = open(Path::new(":memory:"))?;
    let path = dir.path().join("a.json");
    std::fs::write(&path, "[{}]")?;
    assert!(import::import(&mut db, &path).is_err());
    assert_eq!(meta(&db)?["count"], 0);
    assert_eq!(import::cents("1,2"), Some(120));
    assert_eq!(import::cents("WH 5"), None);
    Ok(())
}

#[test]
fn local_collection() -> Result<()> {
    let path = Path::new("../../dataset/mineral_data_german_211119.json");
    if !path.exists() {
        return Ok(());
    }
    let mut db = open(Path::new(":memory:"))?;
    assert_eq!(import::import(&mut db, path)?, 35405);
    assert!(import::import(&mut db, path).is_err());
    let m = meta(&db)?;
    assert_eq!(m["count"], 35405);
    assert_eq!(m["places"].as_array().unwrap().len(), 7288);
    assert_eq!(m["refs"], 6652);
    let ids = find(
        &db,
        Filter {
            q: "Menzenschwand".into(),
            ..Default::default()
        },
    )?;
    assert_eq!(ids.len(), 89);
    let first = rows(&db, ids[..2].to_vec())?;
    assert_eq!(first[0]["country"], "Deutschland");
    let id = ids[0];
    let d = detail(&db, id)?;
    let value = d["original"]["Wert_DM"].as_str().unwrap_or_default();
    let cents = import::cents(value);
    assert!(cents.is_some());
    assert_eq!(d["fields"]["cents"], serde_json::json!(cents));
    assert_eq!(d["fields"]["currency"], "DM");
    let mut edited: Fields = serde_json::from_value(d["fields"].clone())?;
    edited.form = "Neue Beschreibung".into();
    save(&mut db, Some(id), edited, false, &[])?;
    let current = detail(&db, id)?;
    assert_eq!(current["original"], d["original"]);
    assert_eq!(current["fields"]["form"], "Neue Beschreibung");
    Ok(())
}
