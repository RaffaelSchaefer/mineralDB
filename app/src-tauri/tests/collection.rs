use anyhow::Result;
use crystal_journey::{catalog::*, files, import};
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
    let mut db = open(&live)?;
    let id = save(
        &mut db,
        None,
        Fields {
            companions: "Baryt".into(),
            ..specimen("Mz-1")
        },
        false,
        &[],
    )?;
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
    assert_eq!(version(&db)?, 2);
    files::restore(&mut db, &old, dir.path())?;
    assert_eq!(baryt(&db)?, [id]);
    assert_eq!(version(&db)?, 2);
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

#[test]
fn ods_import() -> Result<()> {
    let dir = tempdir()?;
    let mut db = open(Path::new(":memory:"))?;
    let header: String = "A Code|Name|Paragenese| Fundort|Ausbildung|Funddatum|Kaufdatum|Tauschdat.|Kauf-Tauschpreis|Wert DM||Fotolink auf Datenbank|Zweiter Fotolink auf Datenbank"
        .split('|')
        .map(|h| format!("<table:table-cell><text:p>{h}</text:p></table:table-cell>"))
        .collect();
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
    assert!(import::import(&mut db, &invalid).is_err());
    assert!(import::import(&mut db, &ods(&lists, specimen)?).is_err());
    assert_eq!(meta(&db)?["count"], 0);

    let rows = format!("<table:table-row>{header}</table:table-row>{specimen}");
    assert_eq!(
        import::import(&mut db, &ods(&lists, &rows)?)?,
        import::Imported {
            specimens: 2,
            photos: 2,
            links: 6
        }
    );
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
fn local_collection() -> Result<()> {
    let path = Path::new("../../dataset/Mineraliensammlung 047 2026.ods");
    if !path.exists() {
        return Ok(());
    }
    let mut db = open(Path::new(":memory:"))?;
    assert_eq!(import::import(&mut db, path)?.specimens, 55671);
    assert!(import::import(&mut db, path).is_err());
    let m = meta(&db)?;
    assert_eq!(m["count"], 55671);
    assert_eq!(m["places"].as_array().unwrap().len(), 12653);
    assert_eq!(m["refs"], 13103);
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
    use crystal_journey::{Request, Store};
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
    let list = dir.path().join("offen.csv");
    files::unassigned(&list, &open)?;
    assert!(std::fs::read_to_string(list)?.contains("Mz-7 2021.jpg;Nummer mehrfach vergeben;"));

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
