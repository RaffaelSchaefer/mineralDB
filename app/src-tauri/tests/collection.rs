use anyhow::Result;
use calamine::{open_workbook, Data, Reader, Xlsx};
use crystal_journey::{catalog::*, files, import, Language, Request, Store};
use std::io::Write;
use std::path::{Path, PathBuf};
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
fn search_ranks_fields_and_matches() -> Result<()> {
    let mut db = open(Path::new(":memory:"))?;
    let mut add = |code: &str, mineral: &str, rest: Fields| {
        let fields = Fields {
            code: code.into(),
            mineral: mineral.into(),
            currency: "EUR".into(),
            ..rest
        };
        save(&mut db, None, fields, false, &[])
    };
    let none = Fields::default;
    // In der Reihenfolge des Katalogs, also nicht nach Relevanz.
    let bought = add(
        "A-1",
        "Achat",
        Fields {
            kind: "Kauf".into(),
            source: "Quarzhandel Müller 01.".into(),
            year: "2023".into(),
            ..none()
        },
    )?;
    let form = add(
        "C-1",
        "Calcit",
        Fields {
            form: "Rasen auf Quarz".into(),
            ..none()
        },
    )?;
    let place = add(
        "C-2",
        "Calcit",
        Fields {
            place: "Quarzbruch, Pfalz".into(),
            ..none()
        },
    )?;
    let companion = add(
        "C-3",
        "Calcit",
        Fields {
            companions: "Rauchquarz".into(),
            ..none()
        },
    )?;
    let part = add("Q-1", "Rauchquarz", none())?;
    let start = add("Q-2", "Quarzit", none())?;
    let word = add("Q-3", "Quarz xx", none())?;
    let whole = add("Q-10", "Quarz", none())?;
    let code = add("Quarz-9", "Pyrit", none())?;
    let search = |q: &str, sort: &str| {
        find(
            &db,
            Filter {
                q: q.into(),
                sort: sort.into(),
                ..Default::default()
            },
        )
    };
    // Felder in der Reihenfolge A, B, C, D, E, G, darin ganzes Feld, Wort, Wortanfang, Wortteil.
    assert_eq!(
        search("QUARZ", "rank")?,
        [code, whole, word, start, part, companion, place, form, bought]
    );
    assert_eq!(
        search("quarz", "code")?,
        [bought, form, place, companion, part, start, word, whole, code]
    );
    // Die genaue Nummer steht vor denen, die nur so beginnen. Kurze Wörter suchen ohne Index.
    assert_eq!(search("q-1", "rank")?, [part, whole]);
    assert_eq!(search("1", "rank")?, [bought, form, part, whole]);
    assert_eq!(search("calcit c-", "rank")?, [form, place, companion]);
    for q in ["01.2023", "müller 2023", "kauf", "üll 01"] {
        assert_eq!(search(q, "rank")?, [bought], "{q}");
    }
    assert_eq!(search("rasen quarz", "rank")?, [form]);
    Ok(())
}

// Sammlungen und Sicherungen der Version 1 kennen im Suchindex nur Nummer, Mineral und Fundort.
#[test]
fn old_search_index_is_rebuilt() -> Result<()> {
    let dir = tempdir()?;
    let live = dir.path().join("live.sqlite");
    let mut db = rusqlite::Connection::open(&live)?;
    db.execute_batch(include_str!("../src/schema.sql"))?;
    let tx = db.transaction()?;
    let id = write(
        &tx,
        None,
        &Fields {
            companions: "Baryt".into(),
            ..specimen("Mz-1")
        },
        false,
        None,
    )?;
    tx.commit()?;
    db.execute_batch(
        "DELETE FROM search;
        INSERT INTO search(rowid,terms) SELECT id,lower(code||char(10)||mineral) FROM specimen;
        PRAGMA user_version=1",
    )?;
    let old = dir.path().join("alt.sqlite");
    files::backup(&db, &old)?;
    drop(db);
    let baryt = |db: &rusqlite::Connection| {
        find(
            db,
            Filter {
                q: "baryt".into(),
                ..Default::default()
            },
        )
    };
    let version =
        |db: &rusqlite::Connection| db.query_row("PRAGMA user_version", [], |r| r.get::<_, i64>(0));
    let mut db = open(&live)?;
    assert_eq!(baryt(&db)?, [id]);
    assert_eq!(version(&db)?, 10);
    files::restore(&mut db, &old, dir.path())?;
    assert_eq!(baryt(&db)?, [id]);
    assert_eq!(version(&db)?, 10);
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
    let path = dir.path().join("export.xlsx");
    files::export(&db, &path, &[a])?;
    assert!(files::export(&db, &path, &[]).is_err());
    let mut book: Xlsx<_> = open_workbook(path)?;
    let cells = book.worksheet_range("Mineralien")?;
    assert_eq!(cells[(1, 10)], 3.57);
    assert_eq!(cells[(1, 11)], "EUR");
    Ok(())
}

#[test]
fn xlsx_preserves_selection_order_and_literal_text() -> Result<()> {
    let dir = tempdir()?;
    let mut db = open(Path::new(":memory:"))?;
    let mut large = specimen("A1");
    large.cents = Some(9_007_199_254_740_991);
    let a = save(&mut db, None, large, false, &[])?;
    save(&mut db, None, specimen("A2"), false, &[])?;
    let b = save(
        &mut db,
        None,
        Fields {
            mineral: "Hämatit".into(),
            form: "Doppelspat & Quarz\n<5 mm".into(),
            companions: "+Calcit".into(),
            source: "=1+2".into(),
            year: "2025".into(),
            price: "4,20 €".into(),
            cents: None,
            ..specimen("0003")
        },
        false,
        &[],
    )?;
    let path = dir.path().join("Auswahl.xlsx");
    files::export(&db, &path, &[b, a])?;
    let mut book: Xlsx<_> = open_workbook(path)?;
    let cells = book.worksheet_range("Mineralien")?;
    assert_eq!(cells.get_size(), (3, 13));
    assert_eq!(cells[(0, 0)], "Nummer");
    assert_eq!(cells[(0, 12)], "Fotopfade");
    assert_eq!(cells[(1, 0)], "0003");
    assert_eq!(cells[(1, 1)], "Hämatit");
    assert_eq!(cells[(1, 3)], "Deutschland");
    assert_eq!(cells[(1, 4)], "Doppelspat & Quarz\n<5 mm");
    assert_eq!(cells[(1, 5)], "+Calcit");
    assert_eq!(cells[(1, 7)], "=1+2");
    assert_eq!(cells[(1, 8)], 2025.0);
    assert_eq!(cells[(1, 9)], "4,20 €");
    assert_eq!(cells[(1, 10)], Data::Empty);
    assert_eq!(cells[(2, 0)], "A1");
    assert_eq!(cells[(2, 10)], "90071992547409,91");
    assert!(book.worksheet_formula("Mineralien")?.is_empty());
    Ok(())
}

#[test]
fn xlsx_english_labels_leave_collection_and_photo_data_untouched() -> Result<()> {
    let dir = tempdir()?;
    let mut db = open(Path::new(":memory:"))?;
    let mut fields = specimen("0007");
    fields.kind = "Kauf".into();
    fields.source = "Nummer mehrfach vergeben".into();
    let id = save(&mut db, None, fields, false, &[])?;
    let lang = Language::from_code(Some("en"));
    let path = dir.path().join("collection.xlsx");
    files::export_in(&db, &path, &[id], lang)?;
    let mut book: Xlsx<_> = open_workbook(path)?;
    let cells = book.worksheet_range("Minerals")?;
    assert_eq!(cells[(0, 0)], "Number");
    assert_eq!(cells[(0, 2)], "Locality");
    assert_eq!(cells[(0, 5)], "Associated minerals");
    assert_eq!(cells[(0, 12)], "Photo paths");
    assert_eq!(cells[(1, 0)], "0007");
    assert_eq!(cells[(1, 2)], "Menzenschwand, Schwarzwald");
    assert_eq!(cells[(1, 3)], "Deutschland");
    assert_eq!(cells[(1, 6)], "Kauf");
    assert_eq!(cells[(1, 7)], "Nummer mehrfach vergeben");
    assert_eq!(cells[(1, 10)], 3.57);

    let rows = [
        [
            "Ohne.jpg".into(),
            "Keine Stufe mit dieser Nummer".into(),
            String::new(),
        ],
        [
            "Doppelt.jpg".into(),
            "Nummer mehrfach vergeben".into(),
            "Fluorit, Schwarzwald".into(),
        ],
    ];
    let photos = dir.path().join("photos.xlsx");
    files::unassigned_in(&photos, &rows, lang)?;
    let mut book: Xlsx<_> = open_workbook(photos)?;
    let cells = book.worksheet_range("Unassigned photos")?;
    assert_eq!(cells[(0, 1)], "Reason");
    assert_eq!(cells[(1, 1)], "No specimen with this number");
    assert_eq!(cells[(2, 1)], "Duplicate specimen number");
    assert_eq!(cells[(2, 0)], "Doppelt.jpg");
    assert_eq!(cells[(2, 2)], "Fluorit, Schwarzwald");
    for code in [None, Some("de"), Some("fr")] {
        assert_eq!(Language::from_code(code).t("de", "en"), "de");
    }
    Ok(())
}

#[test]
fn xlsx_exits_without_a_partial_file_if_excel_cannot_store_a_cell() -> Result<()> {
    let dir = tempdir()?;
    let path = dir.path().join("Liste.xlsx");
    let long = ["a.jpg".into(), "Mehrdeutig".into(), "a".repeat(32_768)];
    let error = files::unassigned(&path, &[long]).unwrap_err();
    assert!(error.to_string().contains("32.767"));
    assert_eq!(std::fs::read_dir(dir.path())?.count(), 0);
    Ok(())
}

// Wie LibreOffice speichert: leeres erstes Blatt, Bilder vor den Zeilen, Füllung bis zum Blattrand.
fn ods(dir: &Path, rows: &str) -> Result<PathBuf> {
    let path = dir.join("Sammlung.ods");
    let mut zip = zip::ZipWriter::new(std::fs::File::create(&path)?);
    zip.start_file("content.xml", zip::write::SimpleFileOptions::default())?;
    write!(
        zip,
        r#"<office:document-content><office:body><office:spreadsheet>
<table:table table:name="Leer"><table:table-row><table:table-cell/></table:table-row></table:table>
<table:table table:name="Stufen">
<table:shapes><draw:frame><draw:image><text:p/></draw:image></draw:frame></table:shapes>
<table:table-row><table:table-cell><text:p><text:s/></text:p></table:table-cell></table:table-row>
{rows}
<table:table-row table:number-rows-repeated="1048000"><table:table-cell table:number-columns-repeated="1024"/></table:table-row>
</table:table>
<table:table table:name="Notizen"><table:table-row><table:table-cell><text:p>x</text:p></table:table-cell></table:table-row></table:table>
</office:spreadsheet></office:body></office:document-content>"#
    )?;
    zip.finish()?;
    Ok(path)
}

fn collection_ods(dir: &Path, rows: &str) -> Result<PathBuf> {
    let header: String = "A Code|Name|Paragenese| Fundort|Ausbildung|Funddatum|Kaufdatum|Tauschdat.|Kauf-Tauschpreis|Wert DM||Fotolink auf Datenbank|Zweiter Fotolink auf Datenbank"
        .split('|')
        .map(|h| format!("<table:table-cell><text:p>{h}</text:p></table:table-cell>"))
        .collect();
    ods(
        dir,
        &format!("<table:table-row>{header}</table:table-row>{rows}"),
    )
}

#[test]
fn onboarding_only_for_a_new_database_until_dismissed() -> Result<()> {
    let dir = tempdir()?;
    let start = || Store::new(dir.path().into());
    {
        let mut store = start()?;
        assert_eq!(store.execute(Request::Meta)?["onboarding"], true);
        store.select_import_folder(dir.path().into());
        assert!(store.execute(Request::Meta)?["folder"].is_null());
    }
    // Schließen behält den Erststart bei, Überspringen beendet ihn dauerhaft.
    let mut store = start()?;
    assert_eq!(store.execute(Request::Meta)?["onboarding"], true);
    store.select_import_folder(dir.path().into());
    store.execute(Request::DismissImport)?;
    drop(store);
    let meta = start()?.execute(Request::Meta)?;
    assert_eq!(meta["onboarding"], false);
    assert!(meta["folder"].is_null());
    let old = tempdir()?;
    drop(open(&old.path().join("Mineralien.sqlite"))?);
    let mut existing = Store::new(old.path().into())?;
    assert_eq!(existing.execute(Request::Meta)?["onboarding"], false);
    Ok(())
}

fn check_legacy(store: &mut Store, path: &Path) -> Result<serde_json::Value> {
    use serde_json::json;
    let table = store.select_table(path)?;
    assert_eq!(table["legacy"], true);
    let columns = table["columns"]
        .as_array()
        .unwrap()
        .iter()
        .enumerate()
        .map(|(index, c)| json!({"index":index,"target":c["target"]}))
        .collect::<Vec<_>>();
    store.execute(serde_json::from_value(
        json!({"action":"checkTable","mapping":{
            "columns":columns,"separators":{},"currency":table["currency"]
        }}),
    )?)
}

#[test]
fn onboarding_import_and_folder_selection() -> Result<()> {
    use serde_json::json;
    let dir = tempdir()?;
    let file = collection_ods(
        dir.path(),
        r#"<table:table-row>
        <table:table-cell><text:p>Q1</text:p></table:table-cell>
        <table:table-cell><text:p><text:a xlink:href="../../Fotodatenbank/Q1.jpg">Quarz</text:a></text:p></table:table-cell>
    </table:table-row>"#,
    )?;
    let photos = dir.path().join("Fotos");
    std::fs::create_dir(&photos)?;
    let start = || Store::new(dir.path().into());
    let mut store = start()?;
    let table = check_legacy(&mut store, &file)?;
    assert_eq!(table["specimens"], 1);
    assert_eq!(table["links"], 1);
    let preview = || serde_json::from_value(json!({"action":"previewImport","folder":photos}));
    let submit = || {
        serde_json::from_value(json!({
            "action":"import", "folder":photos, "linkPhotos":true, "relocate":true, "indexPhotos":true
        }))
    };
    // Ein vom Webview frei übermittelter Pfad reicht nicht.
    assert!(store.execute(preview()?).is_err());
    store.select_import_folder(photos.clone());
    assert_eq!(store.execute(preview()?)?["missing"], 1);
    assert!(store
        .execute(serde_json::from_value(json!({
            "action":"import", "folder":null, "linkPhotos":true
        }))?)
        .is_err());
    let meta = store.execute(Request::Meta)?;
    assert!(meta["folder"].is_null());
    assert_eq!(meta["onboarding"], true);
    std::fs::write(photos.join("Q1.jpg"), b"")?;
    assert_eq!(store.execute(preview()?)?["photos"], 1);
    let done = store.execute(submit()?)?;
    assert_eq!(done["folderError"], false);
    assert_eq!(done["photos"], 1);
    assert_eq!(done["index"]["kept"], 1);
    assert!(store.execute(submit()?).is_err());
    drop(store);
    let meta = start()?.execute(Request::Meta)?;
    assert_eq!(meta["onboarding"], false);
    assert_eq!(meta["folder"], json!(photos));
    assert_eq!(meta["photos"], 1);
    Ok(())
}

#[test]
fn onboarding_relocates_ods_links_without_indexing_other_photos() -> Result<()> {
    use serde_json::json;
    let dir = tempdir()?;
    let file = collection_ods(
        dir.path(),
        r#"<table:table-row>
        <table:table-cell><text:p>Q1</text:p></table:table-cell>
        <table:table-cell><text:p><text:a xlink:href="../Fotodatenbank/Q1.jpg">Quarz</text:a></text:p></table:table-cell>
        </table:table-row>"#,
    )?;
    let photos = dir.path().join("Neu");
    std::fs::create_dir(&photos)?;
    std::fs::write(photos.join("Q1 Extra.jpg"), b"")?;
    let mut store = Store::new(dir.path().into())?;
    check_legacy(&mut store, &file)?;
    store.select_import_folder(photos.clone());
    let legacy = json!({
        "action": "import", "folder": photos, "linkPhotos": true, "relocate": true
    });
    let mut request = legacy.clone();
    request["indexPhotos"] = json!(false);
    // Weder ein fehlendes noch ein deaktiviertes Flag darf fehlende Verweise übergehen.
    for payload in [legacy, request.clone()] {
        let error = store.execute(serde_json::from_value(payload)?).unwrap_err();
        assert!(error.to_string().contains("Keine Fotos gefunden"));
    }
    assert!(store
        .execute(Request::Import {
            folder: None,
            link_photos: true,
            relocate: false,
            index_photos: true,
        })
        .is_err());
    assert_eq!(store.execute(Request::Meta)?["count"], 0);
    let linked = photos.join("Q1.jpg");
    std::fs::write(&linked, b"")?;
    let done = store.execute(serde_json::from_value(request)?)?;
    assert_eq!(done["photos"], 1);
    assert!(done.get("index").is_none() && done.get("indexError").is_none());
    assert_eq!(store.execute(Request::Meta)?["folder"], json!(photos));
    let detail = store.execute(Request::Detail { id: 1 })?;
    let links = detail["photos"].as_array().unwrap();
    assert_eq!(links.len(), 1);
    assert_eq!(links[0]["path"], json!(linked));
    Ok(())
}

#[test]
fn onboarding_indexes_the_selected_folder_when_requested() -> Result<()> {
    let dir = tempdir()?;
    let photos = dir.path().join("Fotos");
    std::fs::create_dir_all(photos.join("Bilder"))?;
    let indexed = photos.join("Bilder/Q1 Neu.jpg");
    std::fs::write(&indexed, b"")?;
    std::fs::write(photos.join("unbekannt.jpg"), b"")?;
    let original = dir.path().join("Original.jpg");
    std::fs::write(&original, b"")?;
    for (href, link_photos, expected) in [
        ("../Original.jpg", false, 0),
        ("../Original.jpg", true, 1),
        ("../nicht-da.jpg", true, 0),
        ("", false, 0),
    ] {
        let rows = format!(
            r#"<table:table-row>
            <table:table-cell><text:p>Q1</text:p></table:table-cell>
            <table:table-cell><text:p><text:a xlink:href="{href}">Quarz</text:a></text:p></table:table-cell>
            </table:table-row>"#
        );
        let db = tempdir()?;
        let mut store = Store::new(db.path().into())?;
        store.select_import_folder(photos.clone());
        check_legacy(&mut store, &collection_ods(dir.path(), &rows)?)?;
        let done = store.execute(Request::Import {
            folder: Some(photos.clone()),
            link_photos,
            relocate: false,
            index_photos: true,
        })?;
        assert_eq!(done["photos"], expected);
        assert_eq!(done["index"]["added"], 1);
        assert_eq!(store.execute(Request::Meta)?["unassigned"], 1);
        let detail = store.execute(Request::Detail { id: 1 })?;
        let paths = detail["photos"].as_array().unwrap();
        assert_eq!(paths.len(), expected + 1);
        assert!(paths
            .iter()
            .any(|photo| photo["path"] == serde_json::json!(indexed)));
        assert_eq!(
            paths
                .iter()
                .any(|photo| photo["path"] == serde_json::json!(original)),
            expected == 1
        );
    }
    Ok(())
}

#[test]
fn ods_accepts_local_absolute_paths_and_relocates_windows_links() -> Result<()> {
    let dir = tempdir()?;
    let photos = dir.path().join("Neue Fotos");
    std::fs::create_dir_all(photos.join("Bäche"))?;
    let original = dir.path().join("#Foto.jpg");
    std::fs::write(&original, b"")?;
    std::fs::write(photos.join("Bäche/Quarz 1.jpg"), b"")?;
    std::fs::write(photos.join("Bäche/Quarz 2.jpg"), b"")?;
    let rows = format!(
        r#"<table:table-row>
        <table:table-cell><text:p>Q1</text:p></table:table-cell>
        <table:table-cell><text:p>Quarz</text:p></table:table-cell>
        <table:table-cell table:number-columns-repeated="9"/>
        <table:table-cell><text:p>{}</text:p></table:table-cell>
        <table:table-cell><text:p>
        <text:a xlink:href="file:///D:/Alt/Fotodatenbank/B%C3%A4che/Quarz%201.jpg">Foto</text:a>
        <text:a xlink:href="D:\Alt\Fotodatenbank\Bäche\Quarz 2.jpg">Foto</text:a>
        <text:a xlink:href="file://server/Fotodatenbank/Bild.jpg">Netz</text:a>
        <text:a xlink:href="\\server\Freigabe\Bild.jpg">Netz</text:a>
        <text:a xlink:href="file:///D:/Alt/Fotodatenbank/%2e%2e/Bild.jpg">Ungültig</text:a>
        </text:p></table:table-cell>
        </table:table-row>"#,
        original.display()
    );
    let table = import::read(&collection_ods(dir.path(), &rows)?)?;
    assert_eq!(table.links(), 3);
    assert_eq!(table.preview(None)?.photos, 1);
    assert_eq!(table.preview(Some(&photos))?.photos, 2);
    Ok(())
}

#[test]
fn onboarding_remembers_only_the_confirmed_folder() -> Result<()> {
    let dir = tempdir()?;
    let table = collection_ods(
        dir.path(),
        r#"<table:table-row><table:table-cell><text:p>Q1</text:p></table:table-cell></table:table-row>"#,
    )?;
    let saved = dir.path().join("Bisher");
    let selected = dir.path().join("Neu");
    for (folder, expected) in [
        (None, &saved),
        (Some(&saved), &saved),
        (Some(&selected), &selected),
    ] {
        let db = tempdir()?;
        std::fs::write(
            db.path().join("Fotoordner.txt"),
            saved.to_string_lossy().as_bytes(),
        )?;
        let mut store = Store::new(db.path().into())?;
        store.select_import_folder(selected.clone());
        check_legacy(&mut store, &table)?;
        let done = store.execute(Request::Import {
            folder: folder.cloned(),
            link_photos: false,
            relocate: false,
            index_photos: folder.is_some(),
        })?;
        assert_eq!(done["photos"], 0);
        assert_eq!(
            store.execute(Request::Meta)?["folder"],
            serde_json::json!(expected)
        );
    }
    // Die Stufen bleiben erhalten, falls nur das Speichern der Einstellung fehlschlägt.
    let mut store = Store::new(dir.path().into())?;
    std::fs::create_dir(dir.path().join("Fotoordner.txt"))?;
    store.select_import_folder(selected.clone());
    check_legacy(&mut store, &table)?;
    let done = store.execute(Request::Import {
        folder: Some(selected),
        link_photos: false,
        relocate: false,
        index_photos: true,
    })?;
    assert_eq!(done["folderError"], true);
    assert!(done["indexError"].is_string());
    assert_eq!(store.execute(Request::Meta)?["count"], 1);
    Ok(())
}

#[test]
fn ods_import() -> Result<()> {
    let dir = tempdir()?;
    let mut db = open(Path::new(":memory:"))?;
    let specimen = r#"<table:table-row table:number-rows-repeated="2">
<table:table-cell><text:p>Mz-1</text:p></table:table-cell>
<table:table-cell><text:p>Fluorit<text:s text:c="2"/>&amp; <text:span>Baryt</text:span></text:p></table:table-cell>
<table:table-cell/>
<table:table-cell><text:p>Grube Clara,</text:p><text:p>Wolfach</text:p></table:table-cell>
<table:table-cell><text:p><text:a xlink:href="../../Fotodatenbank/Mz%201%20%C3%A4&amp;b.jpg#Mz">Stufe</text:a></text:p></table:table-cell>
<table:table-cell table:number-columns-repeated="3"/>
<table:table-cell table:number-columns-repeated="2" office:value-type="float" office:value="3.5"><text:p>3,5</text:p></table:table-cell>
<table:table-cell/>
<table:table-cell><office:annotation><text:p>Notiz</text:p></office:annotation><text:p><text:a xlink:href="../../Fotodatenbank/fehlt.jpg">a</text:a><text:a xlink:href="../../Fotodatenbank/Mz%201.tif">b</text:a><text:a xlink:href="../../Fotodatenbank/fehlt.jpg"/></text:p></table:table-cell>
<table:table-cell table:number-columns-repeated="1012"/>
</table:table-row>"#;

    // Die Tabelle verlinkt ihre Fotos im Nachbarordner „Fotodatenbank“.
    let (lists, photos) = (dir.path().join("Listen"), dir.path().join("Fotodatenbank"));
    std::fs::create_dir_all(&lists)?;
    std::fs::create_dir_all(&photos)?;
    let photo = photos.join("Mz 1 ä&b.jpg");
    std::fs::write(&photo, include_bytes!("../icons/128x128.png"))?;
    std::fs::write(photos.join("Mz 1.tif"), b"")?;

    let invalid = dir.path().join("a.ods");
    std::fs::write(&invalid, "[{}]")?;
    assert!(import::read(&invalid).is_err());
    assert!(import::read(&ods(&lists, specimen)?).is_err());
    assert!(import::read(&collection_ods(&lists, "")?).is_err());
    let path = collection_ods(&lists, specimen)?;
    let table = import::read(&path)?;
    assert_eq!((table.specimens(), table.links()), (2, 6));
    std::fs::remove_file(path)?;
    assert_eq!(
        table.preview(None)?,
        import::PhotoStats {
            photos: 2,
            missing: 2,
            unsupported: 2
        }
    );
    assert_eq!(meta(&db)?["count"], 0);

    // Eine fehlende Wurzel darf bei „Nein“ keine Dateiprüfung auslösen.
    let offline = dir.path().join("offline");
    assert!(table.preview(Some(&offline)).is_err());
    for folder in [None, Some(&photos), Some(&offline)] {
        let mut without = open(Path::new(":memory:"))?;
        let done = table.import(&mut without, false, folder.map(PathBuf::as_path))?;
        assert_eq!(
            (done.specimens, done.photos, done.missing, done.unsupported),
            (2, 0, 0, 0)
        );
        let d = detail(&without, find(&without, Filter::default())?[0])?;
        assert_eq!(d["photos"], serde_json::json!([]));
        assert_eq!(d["original"]["Fotolink1"], "ab");
    }

    assert_eq!(
        table.import(&mut db, true, None)?,
        import::Imported {
            specimens: 2,
            photos: 2,
            links: 6,
            missing: 2,
            unsupported: 2,
        }
    );
    assert!(table.import(&mut db, false, None).is_err());
    let ids = find(&db, Filter::default())?;
    assert_eq!(ids.len(), 2);
    assert_eq!(
        crystal_journey::catalog::rows(&db, ids.clone())?[1]["reference"],
        true
    );
    let d = detail(&db, ids[1])?;
    assert_eq!(d["fields"]["code"], "Mz-1");
    assert_eq!(d["fields"]["mineral"], "Fluorit  & Baryt");
    assert_eq!(d["fields"]["companions"], "");
    assert_eq!(d["fields"]["place"], "Grube Clara,\nWolfach");
    assert_eq!(d["fields"]["price"], "3,5");
    assert_eq!(d["fields"]["cents"], 350);
    assert_eq!(d["fields"]["form"], "Stufe");
    assert_eq!(d["original"]["Fotolink1"], "ab");
    assert_eq!(d["photos"].as_array().unwrap().len(), 1);
    assert_eq!(d["photos"][0]["path"], photo.to_string_lossy().as_ref());
    assert!(!files::image(&photo, true)?.is_empty());
    assert_eq!(d["original"]["Fotolink2"], "");
    assert_eq!(import::cents("1,2"), Some(120));
    assert_eq!(import::cents("WH 5"), None);
    Ok(())
}

#[test]
fn ods_relocated_photos() -> Result<()> {
    let dir = tempdir()?;
    let lists = dir.path().join("Listen");
    let photos = dir.path().join("Neue Fotos");
    let old = dir.path().join("Fotodatenbank");
    std::fs::create_dir_all(&lists)?;
    std::fs::create_dir_all(photos.join("Bäche"))?;
    std::fs::create_dir_all(old.join("Bäche"))?;
    let relative = "Bäche/#1.JPEG";
    let file = photos.join(relative);
    std::fs::write(old.join(relative), b"")?;
    std::fs::write(photos.join("#1.JPEG"), b"")?;
    let rows = r#"<table:table-row>
<table:table-cell><text:p>Q-1</text:p></table:table-cell>
<table:table-cell><text:p>Quarz</text:p></table:table-cell>
<table:table-cell><text:p>
<text:a xlink:href="../../Fotodatenbank/B%C3%A4che/%231.JPEG">Bild</text:a>
<text:a xlink:href="../../Fotodatenbank/Bäche/%231.JPEG#oben">Noch einmal</text:a>
<text:a xlink:href="https://example.org/bild.jpg">Webseite</text:a>
<text:a xlink:href="../../Fotodatenbank/../Fotodatenbank/Bäche/%231.JPEG">Verzeichniswechsel</text:a>
<text:a xlink:href="../../Fotodatenbank/%2e%2e%2fFotodatenbank/Bäche/%231.JPEG">Maskiert</text:a>
</text:p></table:table-cell></table:table-row>"#;
    let table = import::read(&collection_ods(&lists, rows)?)?;
    assert_eq!(table.links(), 1);
    assert_eq!(table.preview(None)?.photos, 1);
    // Kein Ausweichen auf das Original oder auf den gleichnamigen Treffer im Hauptordner.
    assert_eq!(table.preview(Some(&photos))?.missing, 1);
    #[cfg(unix)]
    {
        std::os::unix::fs::symlink(old.join(relative), &file)?;
        assert_eq!(table.preview(Some(&photos))?.missing, 1);
        std::fs::remove_file(&file)?;
    }
    std::fs::write(&file, b"")?;
    assert_eq!(table.preview(Some(&photos))?.photos, 1);
    std::fs::remove_file(&file)?;
    let mut db = open(Path::new(":memory:"))?;
    assert!(table.import(&mut db, true, Some(&photos)).is_err());
    assert_eq!(meta(&db)?["count"], 0);
    std::fs::write(&file, b"")?;
    // Ein Schreibfehler bei den Fotos darf keine Stufen zurücklassen.
    db.execute_batch(
        "CREATE TRIGGER fail_photo BEFORE INSERT ON photo BEGIN SELECT RAISE(ABORT, 'Fehler'); END;",
    )?;
    assert!(table.import(&mut db, true, Some(&photos)).is_err());
    assert_eq!(meta(&db)?["count"], 0);
    db.execute_batch("DROP TRIGGER fail_photo")?;
    assert_eq!(table.import(&mut db, true, Some(&photos))?.photos, 1);
    let d = detail(&db, find(&db, Filter::default())?[0])?;
    assert_eq!(d["reference"], true);
    assert_eq!(d["photos"][0]["path"], file.to_string_lossy().as_ref());
    Ok(())
}

#[test]
fn extend_an_imported_specimen_after_removing_the_ods() -> Result<()> {
    use serde_json::json;
    let dir = tempdir()?;
    let path = collection_ods(
        dir.path(),
        r#"<table:table-row>
        <table:table-cell><text:p>F-17</text:p></table:table-cell>
        <table:table-cell><text:p>Fluorit</text:p></table:table-cell>
        <table:table-cell/>
        <table:table-cell><text:p>Grube Clara</text:p></table:table-cell>
        <table:table-cell><text:p>Würfel auf Baryt</text:p></table:table-cell>
        <table:table-cell/>
        <table:table-cell><text:p>Börse München 2024</text:p></table:table-cell>
    </table:table-row>"#,
    )?;
    let mut db = open(&dir.path().join("Mineralien.sqlite"))?;
    assert_eq!(
        import::read(&path)?.import(&mut db, false, None)?.specimens,
        1
    );
    let id = find(&db, Filter::default())?[0];
    drop(db);
    std::fs::remove_file(path)?;

    let mut store = Store::new(dir.path().into())?;
    let before = store.execute(Request::Detail { id })?;
    assert_eq!(before["fields"]["form"], "Würfel auf Baryt");
    assert_eq!(before["fields"]["source"], "Börse München");
    let field = store.execute(serde_json::from_value(json!({
        "action":"saveCustomField", "name":"Gewicht", "kind":"number", "unit":"g"
    }))?)?;
    store.execute(serde_json::from_value(json!({
        "action":"save", "id":id, "fields":before["fields"], "confirmed":false, "paths":[],
        "customValues":{(field.to_string()):"53,4"}
    }))?)?;
    drop(store);
    let db = open(&dir.path().join("Mineralien.sqlite"))?;
    let after = detail(&db, id)?;
    assert_eq!(after["fields"], before["fields"]);
    assert_eq!(after["original"], before["original"]);
    assert_eq!(after["customValues"][field.to_string()], "53.4");
    assert_eq!(
        find(
            &db,
            Filter {
                q: "Fluorit 53,4".into(),
                ..Default::default()
            }
        )?,
        [id]
    );
    Ok(())
}

#[test]
fn ods_without_photo_links() -> Result<()> {
    let dir = tempdir()?;
    let rows = r#"<table:table-row>
<table:table-cell><text:p>Q-1</text:p></table:table-cell>
<table:table-cell><text:p>Quarz</text:p></table:table-cell>
<table:table-cell><text:p><text:a xlink:href="https://example.org/foto.jpg">Web</text:a></text:p></table:table-cell>
<table:table-cell><text:p><text:a xlink:href="../Rechnung.pdf">Beleg</text:a></text:p></table:table-cell>
</table:table-row>"#;
    let table = import::read(&collection_ods(dir.path(), rows)?)?;
    assert_eq!(table.links(), 0);
    let mut db = open(Path::new(":memory:"))?;
    assert_eq!(table.import(&mut db, false, None)?.specimens, 1);
    assert_eq!(meta(&db)?["photos"], 0);
    Ok(())
}

#[test]
fn local_collection() -> Result<()> {
    let path = Path::new("../../dataset/Mineraliensammlung 047 2026.ods");
    if !path.exists() {
        return Ok(());
    }
    let mut db = open(Path::new(":memory:"))?;
    let table = import::read(path)?;
    assert_eq!(table.links(), 37067);
    assert_eq!(table.preview(Some(tempdir()?.path()))?.unsupported, 20);
    assert_eq!(table.import(&mut db, false, None)?.specimens, 55671);
    assert!(table.import(&mut db, false, None).is_err());
    let m = meta(&db)?;
    assert_eq!(m["count"], 55671);
    assert_eq!(m["places"].as_array().unwrap().len(), 12653);
    // Mitgezählt sind 137 Stufen mit Fotolinks nur außerhalb der Fotospalten.
    assert_eq!(m["refs"], 13240);
    let duplicate_count:i64=db.query_row("SELECT count(*) FROM (SELECT code FROM specimen WHERE code!='' GROUP BY code COLLATE BINARY HAVING count(*)>1)",[],|r|r.get(0))?;
    assert_eq!(duplicate_count, 1796);
    let ids = find(
        &db,
        Filter {
            q: "Menzenschwand".into(),
            ..Default::default()
        },
    )?;
    assert_eq!(ids.len(), 99);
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

#[test]
fn photo_is_referenced_and_coordinates_survive_restart() -> Result<()> {
    let temp = tempdir()?;
    let path = temp.path().join("Mineralien.sqlite");
    let photo = temp.path().join("Stufe 23.png");
    let source = include_bytes!("../icons/128x128.png");
    std::fs::write(&photo, source)?;
    let mut db = open(&path)?;
    let id = save(
        &mut db,
        None,
        specimen("Mz-23"),
        false,
        &[photo.to_string_lossy().to_string()],
    )?;
    assert_eq!(
        find(
            &db,
            Filter {
                photos: true,
                ..Default::default()
            }
        )?,
        [id]
    );
    let data = detail(&db, id)?;
    let photo_id = data["photos"][0]["id"].as_i64().unwrap();
    let site = data["placeId"].as_i64().unwrap();
    drop(db);
    {
        let mut store = Store::new(temp.path().into())?;
        assert!(store
            .execute(Request::Locate {
                id: site,
                lat: Some(100.),
                lon: Some(0.)
            })
            .is_err());
        store.execute(Request::Locate {
            id: site,
            lat: Some(47.8),
            lon: Some(8.1),
        })?;
    }
    let mut store = Store::new(temp.path().into())?;
    assert_eq!(store.execute(Request::Meta)?["places"][0]["lat"], 47.8);
    let linked = store.photo_path(photo_id)?;
    assert_eq!(linked, photo);
    assert!(!files::image(&linked, true)?.is_empty());
    assert!(!files::image(&linked, false)?.is_empty());
    store.execute(Request::Unlink { id: photo_id })?;
    assert_eq!(store.execute(Request::Meta)?["photos"], 0);
    assert_eq!(std::fs::read(photo)?, source);
    Ok(())
}

#[test]
fn photo_index() -> Result<()> {
    use crystal_journey::index::{index, Indexed};
    let dir = tempdir()?;
    let folder = dir.path().join("#Gesamtforum");
    std::fs::create_dir_all(folder.join("Unterordner"))?;
    let mut db = open(Path::new(":memory:"))?;
    let tx = db.transaction()?;
    let add = |code: &str, place: &str, link: &str| {
        let fields = Fields {
            place: place.into(),
            ..specimen(code)
        };
        let original = serde_json::json!({ "Fotolink1": link }).to_string();
        write(&tx, None, &fields, false, Some(original))
    };
    // Der alte Fotoverweis von Mz-1 nennt ein Foto, dessen Name mit einer anderen Nummer beginnt.
    let one = add("Mz-1", "Menzenschwand", "Mz-9 Foto")?;
    let spaced = add("Ell EW 2-1", "Ellweiler", "")?;
    let clara = add("Mz-7", "Grube Clara, Wolfach", "")?;
    let twin = add("Mz-7", "Menzenschwand", "Mz-7 alt 01Mz-7 alt")?;
    let nine = add("Mz-9", "Menzenschwand", "")?;
    // „01“ steht in mehr alten Fotoverweisen, als ein Foto Stufen haben kann.
    for i in 0..4 {
        add(
            &format!("Q-{i}"),
            "Idar-Oberstein",
            &format!("Q-{i} Achat 01"),
        )?;
    }
    tx.commit()?;
    for name in [
        "Mz-1 2020 (C).JPG",
        "Unterordner/ell ew  2-1 Stufe.png",
        "Mz-7 Wolfach.jpg",
        "Mz-7 2021.jpg",
        "Mz-7 alt 01.jpg",
        "Unterordner/Mz-7 alt 01.jpg",
        "01.jpg",
        "Mz-9 Foto.jpg",
        "Mz-10 a.jpg",
        "Mz-1.tif",
    ] {
        std::fs::write(folder.join(name), b"")?;
    }
    let names = |db: &rusqlite::Connection, id| -> Result<Vec<String>> {
        let photos = detail(db, id)?["photos"].take();
        Ok(photos
            .as_array()
            .unwrap()
            .iter()
            .map(|p| {
                p["path"]
                    .as_str()
                    .unwrap()
                    .rsplit(['/', '\\'])
                    .next()
                    .unwrap()
                    .to_owned()
            })
            .collect())
    };

    let expected = Indexed {
        link: 3,
        code: 2,
        words: 1,
        ambiguous: 1,
        unknown: 2,
        skipped: 1,
        added: 6,
        removed: 0,
        kept: 0,
    };
    let (done, open) = index(&mut db, &folder)?;
    assert_eq!(done, expected);
    assert_eq!(names(&db, one)?, ["Mz-1 2020 (C).JPG", "Mz-9 Foto.jpg"]);
    assert_eq!(names(&db, spaced)?, ["ell ew  2-1 Stufe.png"]);
    assert_eq!(names(&db, clara)?, ["Mz-7 Wolfach.jpg"]);
    assert_eq!(names(&db, twin)?, ["Mz-7 alt 01.jpg", "Mz-7 alt 01.jpg"]);
    assert!(names(&db, nine)?.is_empty());
    assert_eq!(open.len(), 3);
    assert!(open[0][0].ends_with("01.jpg"));
    assert!(open[1][0].ends_with("Mz-10 a.jpg"));
    assert_eq!(open[2][1], "Nummer mehrfach vergeben");
    assert_eq!(
        open[2][2],
        "Fluorit, Grube Clara, Wolfach | Fluorit, Menzenschwand"
    );
    let list = dir.path().join("offen.xlsx");
    files::unassigned(&list, &open)?;
    let mut book: Xlsx<_> = open_workbook(list)?;
    let cells = book.worksheet_range("Fotos ohne Zuordnung")?;
    assert_eq!(cells.get_size(), (4, 3));
    assert_eq!(cells[(0, 2)], "Mögliche Stufen");
    for (i, row) in open.iter().enumerate() {
        for (j, field) in row.iter().enumerate() {
            assert_eq!(cells[(i + 1, j)].to_string(), *field);
        }
    }

    // Ein zweiter Lauf lässt verknüpfte Fotos in Ruhe und entfernt nur, was es nicht mehr gibt.
    std::fs::remove_file(folder.join("Mz-1 2020 (C).JPG"))?;
    let again = index(&mut db, &folder)?.0;
    assert_eq!((again.added, again.removed, again.kept), (0, 1, 5));
    assert_eq!(names(&db, one)?, ["Mz-9 Foto.jpg"]);
    // Ein nicht erreichbarer Ordner darf keine Verknüpfung kosten.
    assert!(index(&mut db, &dir.path().join("fehlt")).is_err());
    assert_eq!(names(&db, one)?, ["Mz-9 Foto.jpg"]);
    Ok(())
}
