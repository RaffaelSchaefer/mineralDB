use anyhow::Result;
use crystal_journey::{catalog, Request, Store};
use rust_xlsxwriter::Workbook;
use serde_json::{json, Value};
use std::{fs, io::Write, path::Path};
use tempfile::tempdir;

fn request(store: &mut Store, payload: Value) -> Result<Value> {
    store.execute(serde_json::from_value(payload)?)
}

fn check(store: &mut Store, columns: Vec<Value>, currency: &str, separator: &str) -> Result<Value> {
    request(
        store,
        json!({
            "action": "checkTable",
            "mapping": {
                "columns": columns, "currency": currency, "separators": {"place": separator}
            }
        }),
    )
}

fn suggestions(table: &Value) -> Vec<Value> {
    table["columns"]
        .as_array()
        .unwrap()
        .iter()
        .enumerate()
        .map(|(index, column)| json!({"index":index, "target":column["target"]}))
        .collect()
}

fn import(store: &mut Store, link_photos: bool) -> Result<Value> {
    store.execute(Request::Import {
        folder: None,
        link_photos,
        relocate: false,
        index_photos: false,
    })
}

// Wie in LibreOffice kann ein Foto hinter einer beliebigen Beschriftung liegen.
fn ods(path: &Path, rows: &[&str], link: Option<(&str, &str)>) -> Result<()> {
    let mut zip = zip::ZipWriter::new(fs::File::create(path)?);
    zip.start_file("content.xml", zip::write::SimpleFileOptions::default())?;
    write!(
        zip,
        r#"<office:document-content><office:body><office:spreadsheet>
        <table:table table:name="Stufen">"#
    )?;
    for row in rows {
        write!(zip, "<table:table-row>")?;
        for cell in row.split(';') {
            write!(zip, "<table:table-cell><text:p>")?;
            if let Some((_, href)) = link.filter(|(label, _)| *label == cell) {
                write!(zip, r#"<text:a xlink:href="{href}">{cell}</text:a>"#)?;
            } else {
                write!(zip, "{cell}")?;
            }
            write!(zip, "</text:p></table:table-cell>")?;
        }
        write!(zip, "</table:table-row>")?;
    }
    write!(
        zip,
        "</table:table></office:spreadsheet></office:body></office:document-content>"
    )?;
    zip.finish()?;
    Ok(())
}

#[test]
fn xlsx_ods_and_csv_produce_the_same_specimens() -> Result<()> {
    let dir = tempdir()?;
    let rows = [
        "Ort;Nummer;Land;Mineral;Grube;Wert;Notiz;Notiz;",
        "Moosfeld;001;Österreich;Hämatit;Grube Rot;12,30;rot;alt;Lose",
        "Birkenau;002;Deutschland;Quarz;;2,05;;klar;",
    ];
    let mut workbook = Workbook::new();
    let sheet = workbook.add_worksheet();
    for (i, row) in rows.iter().enumerate() {
        sheet.write_row(i as u32, 0, row.split(';'))?;
    }
    workbook.save(dir.path().join("Liste.xlsx"))?;
    ods(&dir.path().join("Liste.ods"), &rows, None)?;
    fs::write(dir.path().join("Liste.csv"), rows.join("\n"))?;

    let mut results = Vec::new();
    for ext in ["xlsx", "ods", "csv"] {
        let mut store = Store::new(dir.path().join(ext))?;
        let table = store.select_table(&dir.path().join(format!("Liste.{ext}")))?;
        assert_eq!(table["columns"][3]["target"], "mineral");
        let columns = [
            (4, "place"),
            (0, "place"),
            (2, "place"),
            (1, "code"),
            (3, "mineral"),
            (5, "value"),
            (6, "skip"),
            (7, "skip"),
            (8, "skip"),
        ]
        .map(|(index, target)| json!({"index":index,"target":target}))
        .to_vec();
        let review = check(&mut store, columns.clone(), "DM", " / ")?;
        assert_eq!(
            review["rows"][0]["fields"]["place"],
            "Grube Rot / Moosfeld / Österreich"
        );
        assert_eq!(review["rows"][0]["fields"]["currency"], "DM");
        let review = check(&mut store, columns, "EUR", ", ")?;
        assert_eq!(store.execute(Request::Meta)?["count"], 0);
        assert_eq!(import(&mut store, false)?["specimens"], 2);
        let first = store.execute(Request::Detail { id: 1 })?;
        let second = store.execute(Request::Detail { id: 2 })?;
        assert_eq!(first["fields"], review["rows"][0]["fields"]);
        assert_eq!(first["fields"]["code"], "001");
        assert_eq!(first["fields"]["currency"], "EUR");
        assert_eq!(first["fields"]["cents"], 1230);
        assert_eq!(first["fields"]["place"], "Grube Rot, Moosfeld, Österreich");
        assert_eq!(first["country"], "Österreich");
        assert_eq!(second["fields"]["place"], "Birkenau, Deutschland");
        // Doppelte und leere Spaltennamen dürfen keine Originalwerte verdrängen.
        let original = first["original"].as_object().unwrap();
        for value in ["rot", "alt", "Lose"] {
            assert!(original.values().any(|v| v == value));
        }
        results.push([first, second]);
    }
    assert_eq!(results[0], results[1]);
    assert_eq!(results[1], results[2]);
    Ok(())
}

#[test]
fn csv_encoding_delimiter_row_numbers_and_frozen_review() -> Result<()> {
    let dir = tempdir()?;
    let path = dir.path().join("Liste.csv");
    fs::write(
        &path,
        b"Nummer;Mineral;Wert;Text\r\n\
        Q1;H\xe4matit;1,20;\"wei\xdf; 5 \x80\"\r\n\
        Q2;;8,15;offen\r\n\
        q1;Fluorit;unklar;rot\r\n",
    )?;
    let mut store = Store::new(dir.path().into())?;
    let table = store.select_table(&path)?;
    assert_eq!(
        table["csv"],
        json!({"delimiter":";","encoding":"windows-1252"})
    );
    let configure = |csv: &Value| json!({"action":"configureTable","sheet":0,"header":1,"csv":csv});
    let wrong = request(
        &mut store,
        configure(&json!({"delimiter":"\t","encoding":"windows-1252"})),
    )?;
    assert_eq!(wrong["columns"].as_array().unwrap().len(), 1);
    let corrected = request(&mut store, configure(&table["csv"]))?;
    assert_eq!(corrected["columns"][1]["sample"], "Hämatit");
    let review = check(&mut store, suggestions(&corrected), "DM", ", ")?;
    assert_eq!(review["specimens"], 2);
    assert_eq!(review["duplicates"], json!([2, 4]));
    assert_eq!(review["missing"], json!([3]));
    assert_eq!(review["invalid"], json!([4]));
    fs::write(&path, "Mineral\nCalcit")?;
    assert_eq!(import(&mut store, false)?["specimens"], 2);
    let first = store.execute(Request::Detail { id: 1 })?;
    assert_eq!(first["fields"]["mineral"], "Hämatit");
    assert_eq!(first["fields"]["cents"], 120);
    assert_eq!(first["fields"]["currency"], "DM");
    assert_eq!(first["original"]["Text"], "weiß; 5 €");
    let last = store.execute(Request::Detail { id: 2 })?;
    assert_eq!(last["fields"]["cents"], Value::Null);
    assert_eq!(last["original"]["Wert"], "unklar");
    Ok(())
}

#[test]
fn legacy_suggestions_preserve_empty_mineral_acquisition_dm_and_photo() -> Result<()> {
    let dir = tempdir()?;
    let path = dir.path().join("Alt.ods");
    let photo = dir.path().join("F1.jpg");
    fs::write(&photo, b"")?;
    ods(
        &path,
        &[
            "A Code;Name;Paragenese;Fundort;Ausbildung;Funddatum;Kaufdatum;Tauschdat.;\
             Kauf-Tauschpreis;Wert DM;;Fotolink auf Datenbank;Zweiter Fotolink auf Datenbank",
            "F1;;Baryt;Grube Nord;Würfel;;Börse 1998;;5;7,50;;Bild;",
        ],
        Some(("Bild", "../F1.jpg")),
    )?;
    let mut store = Store::new(dir.path().into())?;
    let table = store.select_table(&path)?;
    assert_eq!(table["legacy"], true);
    assert_eq!(table["currency"], "DM");
    let review = check(
        &mut store,
        suggestions(&table),
        table["currency"].as_str().unwrap(),
        ", ",
    )?;
    assert_eq!(review["missing"], json!([2]));
    assert_eq!(review["specimens"], 1);
    assert_eq!(review["links"], 1);
    assert_eq!(import(&mut store, true)?["photos"], 1);
    let specimen = store.execute(Request::Detail { id: 1 })?;
    assert_eq!(
        specimen["fields"],
        json!({
            "code":"F1", "mineral":"", "companions":"Baryt", "place":"Grube Nord", "form":"Würfel",
            "kind":"Kauf", "year":"1998", "source":"Börse", "price":"5", "cents":750, "currency":"DM"
        })
    );
    assert_eq!(specimen["original"]["Wert_DM"], "7,50");
    assert_eq!(specimen["original"]["Fotolink1"], "Bild");
    assert_eq!(specimen["photos"][0]["path"], json!(photo));
    Ok(())
}

#[test]
fn xlsx_selects_worksheet_header_and_photo_target() -> Result<()> {
    let dir = tempdir()?;
    let path = dir.path().join("Liste.xlsx");
    let photo = dir.path().join("Q 1.jpg");
    fs::write(&photo, b"")?;
    // rust_xlsxwriter würde „file:///“ bei Unix-Pfaden als relativen Link speichern.
    let target = tauri::Url::from_file_path(&photo)
        .unwrap()
        .as_str()
        .replacen("file:", "FILE:", 1);
    let mut workbook = Workbook::new();
    workbook
        .add_worksheet()
        .set_name("Info")?
        .write(0, 0, "Einleitung")?;
    let sheet = workbook.add_worksheet().set_name("Stufen")?;
    sheet
        .write(0, 0, "Liste")?
        .write_row(1, 0, ["Mineral", "Foto", "Wert"])?;
    sheet
        .write(2, 0, "Quarz")?
        .write_url_with_text(2, 1, target.as_str(), "Bild")?
        .write(2, 2, 4.75)?;
    workbook.save(&path)?;
    let mut store = Store::new(dir.path().into())?;
    let table = store.select_table(&path)?;
    assert_eq!(table["sheets"], json!(["Info", "Stufen"]));
    let selected = request(
        &mut store,
        json!({"action":"configureTable","sheet":1,"header":2,"csv":null}),
    )?;
    assert_eq!(selected["columns"][0]["hasLinks"], false);
    assert_eq!(selected["columns"][1]["hasLinks"], true);
    let review = check(&mut store, suggestions(&selected), "EUR", ", ")?;
    assert_eq!(review["rows"][0]["number"], 3);
    assert_eq!(review["rows"][0]["fields"]["cents"], 475);
    assert_eq!(review["links"], 1);
    assert_eq!(import(&mut store, true)?["photos"], 1);
    let specimen = store.execute(Request::Detail { id: 1 })?;
    assert_eq!(specimen["photos"][0]["path"], json!(photo));
    Ok(())
}

#[test]
fn cancel_and_write_error_leave_no_specimens_or_places() -> Result<()> {
    let dir = tempdir()?;
    let path = dir.path().join("Liste.csv");
    fs::write(&path, "Mineral;Fundort\nQuarz;Tal\nCalcit;Berg")?;
    let mut store = Store::new(dir.path().into())?;
    let table = store.select_table(&path)?;
    assert!(check(
        &mut store,
        vec![
            json!({"index":0,"target":"skip"}),
            json!({"index":1,"target":"place"})
        ],
        "EUR",
        ", "
    )
    .is_err());
    check(&mut store, suggestions(&table), "EUR", ", ")?;
    request(&mut store, json!({"action":"cancelImport"}))?;
    assert!(import(&mut store, false).is_err());
    assert_eq!(store.execute(Request::Meta)?["count"], 0);
    drop(store);
    let mut store = Store::new(dir.path().into())?;
    assert_eq!(store.execute(Request::Meta)?["onboarding"], true);

    let table = store.select_table(&path)?;
    let db = rusqlite::Connection::open(dir.path().join("Mineralien.sqlite"))?;
    db.execute_batch(
        "CREATE TRIGGER fail_second BEFORE INSERT ON specimen
        WHEN NEW.mineral='Calcit' BEGIN SELECT RAISE(ABORT, 'Fehler'); END;",
    )?;
    check(&mut store, suggestions(&table), "EUR", ", ")?;
    assert!(import(&mut store, false).is_err());
    assert_eq!(store.execute(Request::Meta)?["onboarding"], true);
    assert_eq!(store.execute(Request::Meta)?["count"], 0);
    assert_eq!(
        db.query_row("SELECT count(*) FROM place", [], |row| row.get::<_, i64>(0))?,
        0
    );
    db.execute_batch("DROP TRIGGER fail_second")?;
    assert_eq!(import(&mut store, false)?["specimens"], 2);
    assert_eq!(store.execute(Request::Meta)?["onboarding"], false);
    Ok(())
}

#[test]
fn changing_encoding_invalidates_review_and_import_rechecks_empty_collection() -> Result<()> {
    let dir = tempdir()?;
    let path = dir.path().join("Liste.csv");
    fs::write(&path, "Mineral;Nummer\nHämatit;H1")?;
    let mut store = Store::new(dir.path().into())?;
    let table = store.select_table(&path)?;
    let configure = |encoding: &str| {
        json!({"action":"configureTable","sheet":0,"header":1,
        "csv":{"delimiter":";","encoding":encoding}})
    };
    let wrong = request(&mut store, configure("windows-1252"))?;
    assert_ne!(wrong["columns"][0]["sample"], "Hämatit");
    check(&mut store, suggestions(&wrong), "EUR", ", ")?;
    let corrected = request(&mut store, configure("utf-8"))?;
    assert_eq!(corrected["columns"], table["columns"]);
    assert!(import(&mut store, false).is_err());
    check(&mut store, suggestions(&corrected), "EUR", ", ")?;
    // Nach der Prüfung hat eine zweite Verbindung die erste Stufe gespeichert.
    let mut db = catalog::open(&dir.path().join("Mineralien.sqlite"))?;
    let existing = catalog::Fields {
        mineral: "Pyrit".into(),
        currency: "EUR".into(),
        ..Default::default()
    };
    let id = catalog::save(&mut db, None, existing, false, &[])?;
    assert!(import(&mut store, false).is_err());
    assert_eq!(store.execute(Request::Meta)?["count"], 1);
    assert_eq!(
        store.execute(Request::Detail { id })?["fields"]["mineral"],
        "Pyrit"
    );
    Ok(())
}

#[test]
fn large_review_checks_the_last_row_but_returns_only_a_sample() -> Result<()> {
    let dir = tempdir()?;
    let path = dir.path().join("Liste.csv");
    fs::write(
        &path,
        format!("Mineral;Wert\n{}Quarz;?\n", "Calcit;2,50\n".repeat(54_999)),
    )?;
    let mut store = Store::new(dir.path().into())?;
    let table = store.select_table(&path)?;
    let review = check(&mut store, suggestions(&table), "EUR", ", ")?;
    assert_eq!(review["specimens"], 55_000);
    assert_eq!(review["invalid"], json!([55_001]));
    assert!((1..=100).contains(&review["rows"].as_array().unwrap().len()));
    assert_eq!(store.execute(Request::Meta)?["count"], 0);
    Ok(())
}

#[test]
fn sample_uses_source_rows_and_never_replaces_the_checked_import() -> Result<()> {
    let dir = tempdir()?;
    let path = dir.path().join("Liste.csv");
    let note = "ä".repeat(161);
    fs::write(&path, format!(
        "Mineral;Wert;Jahr;Foto;Notiz\nBaryt;4,75;2024;Bild.jpg;{note}\n\n;1;2019;;fehlt\n\nHämatit;?;unbekannt;;rot"
    ))?;
    let mut store = Store::new(dir.path().into())?;
    let table = store.select_table(&path)?;
    fs::remove_file(&path)?;
    let sample = |mut selector: Value| {
        selector["action"] = json!("sampleTable");
        selector["mapping"] = json!({
            "columns": suggestions(&table), "currency": "EUR", "separators": {}
        });
        selector
    };
    let first = request(&mut store, sample(json!({"index":0})))?;
    assert_eq!(first["number"], 2);
    assert_eq!(first["cells"], table["preview"][0]["cells"]);
    assert_eq!(first["cells"][4], format!("{}…", "ä".repeat(159)));
    assert_eq!(first["links"], 1);
    assert_eq!(first["invalid"], false);
    assert_eq!(first["acquisition"], false);
    assert!(import(&mut store, false).is_err());

    let review = check(&mut store, suggestions(&table), "EUR", ", ")?;
    assert_eq!(first["fields"], review["rows"][0]["fields"]);
    let skipped = request(&mut store, sample(json!({"row":4})))?;
    assert_eq!(skipped["index"], 1);
    assert_eq!(skipped["cells"][4], "fehlt");
    assert_eq!(skipped["fields"], Value::Null);
    let last = request(&mut store, sample(json!({"row":6})))?;
    assert_eq!(last, request(&mut store, sample(json!({"index":2})))?);
    assert_eq!(last["fields"], review["rows"][1]["fields"]);
    assert_eq!(last["invalid"], true);
    assert_eq!(last["acquisition"], true);
    for selector in [
        json!({}),
        json!({"row":2,"index":0}),
        json!({"index":3}),
        json!({"row":1}),
        json!({"row":3}),
        json!({"row":7}),
    ] {
        assert!(request(&mut store, sample(selector)).is_err());
    }

    let mut other = sample(json!({"index":0}));
    other["mapping"]["currency"] = json!("DM");
    assert_eq!(request(&mut store, other)?["fields"]["currency"], "DM");
    assert_eq!(import(&mut store, false)?["specimens"], 2);
    let saved = store.execute(Request::Detail { id: 1 })?;
    assert_eq!(saved["fields"], first["fields"]);
    assert_eq!(saved["original"]["Notiz"], note);
    Ok(())
}

#[test]
fn currency_suffixes_must_agree_with_the_selected_currency() -> Result<()> {
    let dir = tempdir()?;
    let path = dir.path().join("Werte.csv");
    fs::write(
        &path,
        "Mineral;Wert DM\nQuarz;7,75 DM\nFluorit;12,50 EUR\nBaryt;€ 3,50",
    )?;
    let mut store = Store::new(dir.path().into())?;
    let info = store.select_table(&path)?;
    assert_eq!(info["currency"], "DM");
    let dm = check(&mut store, suggestions(&info), "DM", ", ")?;
    assert_eq!(dm["invalid"], json!([3, 4]));
    assert_eq!(dm["rows"][0]["fields"]["cents"], 775);
    let eur = check(&mut store, suggestions(&info), "EUR", ", ")?;
    assert_eq!(eur["invalid"], json!([2]));
    assert_eq!(eur["rows"][1]["fields"]["cents"], 1250);
    assert_eq!(eur["rows"][2]["fields"]["cents"], 350);
    Ok(())
}

#[test]
fn column_hints_include_links_beyond_preview_without_exposing_targets() -> Result<()> {
    let dir = tempdir()?;
    let path = dir.path().join("Links.ods");
    let mut rows = vec!["Mineral;Notiz;Foto"];
    rows.extend(["Quarz;hell;Bild.jpg"; 60]);
    rows.push("Fluorit;Abbildung;");
    ods(&path, &rows, Some(("Abbildung", "../Ziel.jpg")))?;
    let mut store = Store::new(dir.path().into())?;
    let info = store.select_table(&path)?;
    assert_eq!(info["columns"][1]["hasLinks"], true);
    assert_eq!(info["columns"][1]["target"], "skip");
    assert_eq!(info["columns"][2]["hasLinks"], false);
    assert!(!info.to_string().contains("Ziel.jpg"));
    Ok(())
}

#[test]
fn hyperlinks_and_plain_photo_paths_keep_their_order() -> Result<()> {
    let dir = tempdir()?;
    let path = dir.path().join("Fotos.ods");
    let first = dir.path().join("eins.jpg");
    fs::write(&first, b"")?;
    fs::write(dir.path().join("zwei.jpg"), b"")?;
    ods(
        &path,
        &["Mineral;Foto", "Baryt;zwei.jpg"],
        Some(("Baryt", "../eins.jpg")),
    )?;
    let mut store = Store::new(dir.path().into())?;
    let info = store.select_table(&path)?;
    let mut columns = suggestions(&info);
    columns.reverse();
    check(&mut store, columns, "EUR", ", ")?;
    assert_eq!(import(&mut store, true)?["photos"], 2);
    let d = store.execute(Request::Detail { id: 1 })?;
    assert_eq!(d["photos"][0]["path"], json!(first));
    Ok(())
}

#[test]
fn legacy_header_allows_extra_columns_without_losing_unnamed_rows() -> Result<()> {
    let dir = tempdir()?;
    let path = dir.path().join("Alt.csv");
    fs::write(&path, "A Code;Name;Paragenese;Fundort;Ausbildung;Funddatum;Kaufdatum;Tauschdat.;Kauf-Tauschpreis;Wert DM;;Fotolink auf Datenbank;Zweiter Fotolink auf Datenbank;Notiz;\nF1;;Baryt;Grube Nord;Würfel;;Börse 1998;;5;7,50;;Bild;;Zusatz;")?;
    let mut store = Store::new(dir.path().into())?;
    let table = store.select_table(&path)?;
    assert_eq!(table["legacy"], true);
    let review = check(&mut store, suggestions(&table), "DM", ", ")?;
    assert_eq!(review["missing"], json!([2]));
    assert_eq!(import(&mut store, false)?["specimens"], 1);
    let d = store.execute(Request::Detail { id: 1 })?;
    assert_eq!(d["original"]["Fotolink1"], "Bild");
    assert_eq!(d["original"]["Notiz"], "Zusatz");
    Ok(())
}

#[test]
fn literal_photo_names_and_grouped_decimal_comma_amounts() -> Result<()> {
    let dir = tempdir()?;
    let path = dir.path().join("Stufen.csv");
    let photo = dir.path().join("Stufe #3%20.jpg");
    fs::write(&photo, b"")?;
    fs::write(&path, "Mineral;Wert;Foto\nBaryt;1.234,50 EUR;Stufe #3%20.jpg\nQuarz;12.34,50;\nHämatit;1.234;\nGips;1.234.567,8;")?;
    let mut store = Store::new(dir.path().into())?;
    let table = store.select_table(&path)?;
    let review = check(&mut store, suggestions(&table), "EUR", ", ")?;
    assert_eq!(review["invalid"], json!([3, 4]));
    assert_eq!(review["rows"][0]["fields"]["cents"], 123450);
    assert_eq!(review["rows"][3]["fields"]["cents"], 123456780);
    assert_eq!(import(&mut store, true)?["photos"], 1);
    let d = store.execute(Request::Detail { id: 1 })?;
    assert_eq!(d["photos"][0]["path"], json!(photo));
    Ok(())
}
