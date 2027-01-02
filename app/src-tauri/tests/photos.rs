use anyhow::Result;
use calamine::{open_workbook, Data, Reader, Xlsx};
use crystal_journey::{catalog::*, files, index, trash, Request, Store};
use rusqlite::Connection;
use serde_json::json;
use std::fs;
use tempfile::tempdir;

fn sample(code: &str) -> Fields {
    Fields {
        mineral: "Quarz".into(),
        code: code.into(),
        currency: "EUR".into(),
        ..Default::default()
    }
}

#[cfg(target_os = "linux")]
#[test]
fn photo_index_distinguishes_linux_paths_but_matches_codes_without_case() -> Result<()> {
    let dir = tempdir()?;
    let mut db = open(&dir.path().join("live.sqlite"))?;
    let id = save(&mut db, None, sample("A"), false, &[])?;
    fs::write(dir.path().join("A.jpg"), b"original")?;
    assert_eq!(index::index(&mut db, dir.path())?.0.added, 1);
    let second = dir.path().join("a.jpg");
    if second.try_exists()? {
        return Ok(()); // Das temporäre Verzeichnis liegt auf einem Datenträger ohne Fallunterscheidung.
    }
    fs::write(second, b"second")?;
    let stats = index::index(&mut db, dir.path())?.0;
    assert_eq!((stats.kept, stats.added, stats.removed), (1, 1, 0));
    assert_eq!(detail(&db, id)?["photos"].as_array().unwrap().len(), 2);
    Ok(())
}

#[test]
fn favorites_are_first_and_hidden_images_follow_the_device_setting() -> Result<()> {
    let dir = tempdir()?;
    let path = dir.path().join("Mineralien.sqlite");
    let mut db = open(&path)?;
    let names = ["A.jpg", "B.jpg", "B second.jpg"];
    let paths = names.map(|name| dir.path().join(name).to_string_lossy().into_owned());
    for name in &paths {
        fs::write(name, b"original")?;
    }
    let a = save(&mut db, None, sample("A"), false, &paths[..1])?;
    let b = save(&mut db, None, sample("B"), false, &paths[1..])?;
    let first = detail(&db, b)?["photos"][0]["id"].as_i64().unwrap();
    let second = detail(&db, b)?["photos"][1]["id"].as_i64().unwrap();
    drop(db);
    let mut store = Store::new(dir.path().into())?;
    let gallery = || Request::Find {
        filter: Filter {
            photos: true,
            ..Default::default()
        },
    };
    let mark = |id, favorite, hidden| Request::SetPhoto {
        id,
        favorite,
        hidden,
    };
    assert_eq!(store.execute(gallery())?, json!([a, b]));
    store.execute(serde_json::from_value(
        json!({"action":"setPhoto","id":second,"favorite":true}),
    )?)?;
    assert_eq!(store.execute(gallery())?, json!([b, a]));
    assert_eq!(
        store.execute(Request::Detail { id: b })?["photos"][0]["id"],
        second
    );
    let covers = || Request::Rows { ids: vec![b] };
    assert_eq!(store.execute(covers())?[0]["photo"], second);
    store.execute(mark(second, None, Some(true)))?;
    assert!(store.photo_path(second).is_err());
    assert_eq!(store.execute(gallery())?, json!([a, b]));
    assert_eq!(store.execute(covers())?[0]["photo"], first);
    store.execute(mark(first, None, Some(true)))?;
    assert_eq!(store.execute(gallery())?, json!([a]));
    assert_eq!(store.execute(Request::Meta)?["photos"], 1);
    assert_eq!(
        store.execute(Request::Detail { id: b })?["photos"],
        json!([])
    );
    assert!(store.execute(covers())?[0]["photo"].is_null());
    let mut db = open(&path)?;
    assert_eq!(
        find(
            &db,
            Filter {
                sort: "photo".into(),
                ..Default::default()
            }
        )?,
        vec![b, a]
    );
    let list = dir.path().join("list.xlsx");
    files::export(&db, &list, &[a, b])?;
    let mut book: Xlsx<_> = open_workbook(list)?;
    let cells = book.worksheet_range("Mineralien")?;
    assert_eq!(cells[(1, 12)], paths[0].as_str());
    assert_eq!(cells[(2, 12)], Data::Empty);
    assert_eq!(index::index(&mut db, dir.path())?.0.kept, 3);
    store.execute(Request::ShowHidden { show: true })?;
    drop(store);
    let mut store = Store::new(dir.path().into())?;
    assert_eq!(store.execute(Request::Meta)?["showHidden"], true);
    assert_eq!(store.execute(gallery())?, json!([b, a]));
    assert_eq!(store.execute(covers())?[0]["hidden"], true);
    assert_eq!(store.execute(covers())?[0]["favorite"], true);
    assert_eq!(store.photo_path(second)?.to_string_lossy(), paths[2]);
    trash::move_to_trash(&db, b)?;
    assert!(store.execute(mark(second, Some(false), None)).is_err());
    assert!(store.photo_path(second).is_err());
    trash::recover(&db, b)?;
    store.execute(mark(second, None, Some(false)))?;
    store.execute(Request::ShowHidden { show: false })?;
    assert_eq!(store.execute(covers())?[0]["photo"], second);
    assert_eq!(store.execute(gallery())?, json!([b, a]));
    store.execute(mark(second, Some(false), None))?;
    assert_eq!(store.execute(gallery())?, json!([a, b]));
    assert_eq!(fs::read(&paths[2])?, b"original");
    Ok(())
}

#[test]
fn label_photos_use_only_visible_favorites_even_in_management_mode() -> Result<()> {
    let dir = tempdir()?;
    let mut db = open(&dir.path().join("Mineralien.sqlite"))?;
    let paths = ["red.png", "green.png", "blue.png"]
        .map(|name| dir.path().join(name).to_string_lossy().into_owned());
    for (channel, path) in paths.iter().enumerate() {
        let mut color = [0u8; 3];
        color[channel] = 255;
        image::RgbImage::from_pixel(32, 16, image::Rgb(color)).save(path)?;
    }
    let a = save(&mut db, None, sample("A"), false, &paths)?;
    let b = save(&mut db, None, sample("B"), false, &[])?;
    let mut store = Store::new(dir.path().into())?;
    store.execute(Request::ShowHidden { show: true })?;
    let selected = || -> Result<_> {
        let path = store.label_photo_path(a)?.unwrap();
        let image = image::load_from_memory(&files::label_image(&path)?)?.into_rgb8();
        assert_eq!(image.dimensions(), (32, 16));
        Ok(image.get_pixel(0, 0).0)
    };
    assert!(selected()?[0] > 250);
    db.execute("UPDATE photo SET favorite=1 WHERE path<>?", [&paths[0]])?;
    assert!(selected()?[1] > 250);
    db.execute("UPDATE photo SET hidden=1 WHERE path=?", [&paths[1]])?;
    assert!(selected()?[2] > 250);
    fs::remove_file(&paths[2])?;
    assert!(selected().is_err()); // Kein stiller Wechsel zum nächsten Foto.
    fs::write(&paths[2], b"unreadable")?;
    assert!(selected().is_err());
    db.execute("UPDATE photo SET hidden=1 WHERE favorite=1", [])?;
    assert!(selected()?[0] > 250);
    assert_eq!(store.label_photo_path(b)?, None);
    let rows = crystal_journey::label_data::rows(&db, &[a, b])?;
    assert!(!rows.to_string().contains(".png"));
    assert!(rows[0].get("photo").is_none());
    db.execute("UPDATE photo SET hidden=1", [])?;
    assert_eq!(store.label_photo_path(a)?, None);
    db.execute("UPDATE photo SET hidden=0", [])?;
    trash::move_to_trash(&db, a)?;
    assert_eq!(store.label_photo_path(a)?, None);
    Ok(())
}

#[test]
fn label_photos_are_oriented_bounded_metadata_free_copies() -> Result<()> {
    use image::{codecs::jpeg::JpegEncoder, ImageEncoder};
    let dir = tempdir()?;
    let path = dir.path().join("private.jpg");
    let mut original = Vec::new();
    let mut encoder = JpegEncoder::new(&mut original);
    // TIFF-Header und ein EXIF-Eintrag, Ausrichtung 6 = 90° im Uhrzeigersinn.
    encoder.set_exif_metadata(vec![
        73, 73, 42, 0, 8, 0, 0, 0, 1, 0, 18, 1, 3, 0, 1, 0, 0, 0, 6, 0, 0, 0, 0, 0, 0, 0,
    ])?;
    encoder.encode_image(&image::RgbImage::new(1500, 150))?;
    fs::write(&path, &original)?;
    let bytes = files::label_image(&path)?;
    assert_eq!(image::guess_format(&bytes)?, image::ImageFormat::Jpeg);
    assert_eq!(
        image::load_from_memory(&bytes)?.into_rgb8().dimensions(),
        (120, 1200)
    );
    assert!(!bytes.windows(4).any(|chunk| chunk == b"Exif"));
    assert_eq!(fs::read(path)?, original);

    let transparent = dir.path().join("transparent.png");
    image::RgbaImage::from_pixel(8, 8, image::Rgba([255, 0, 0, 0])).save(&transparent)?;
    let image = image::load_from_memory(&files::label_image(&transparent)?)?.into_rgb8();
    assert_eq!(image.get_pixel(0, 0).0, [255; 3]);
    Ok(())
}

#[test]
fn old_backups_start_visible_and_new_backups_preserve_photo_flags() -> Result<()> {
    let dir = tempdir()?;
    let old = dir.path().join("v3.sqlite");
    let mut db = Connection::open(&old)?;
    db.execute_batch(include_str!("../src/schema.sql"))?;
    db.execute_batch(include_str!("../src/trash.sql"))?;
    let tx = db.transaction()?;
    let id = write(&tx, None, &sample("Q"), false, None)?;
    tx.execute(
        "INSERT INTO photo(specimen_id,path) VALUES (?, 'Q.jpg')",
        [id],
    )?;
    tx.commit()?;
    drop(db);
    let mut live = open(&dir.path().join("live.sqlite"))?;
    files::restore(&mut live, &old, dir.path())?;
    let photos = &detail(&live, id)?["photos"];
    assert_eq!(photos[0]["favorite"], false);
    assert_eq!(photos[0]["hidden"], false);
    live.execute("UPDATE photo SET favorite=1, hidden=1", [])?;
    let backup = dir.path().join("v4.sqlite");
    files::backup(&live, &backup)?;
    let other = tempdir()?;
    let mut fresh = open(&other.path().join("new.sqlite"))?;
    files::restore(&mut fresh, &backup, other.path())?;
    assert_eq!(detail(&fresh, id)?["photos"], json!([]));
    fresh.execute("UPDATE photo_preferences SET show_hidden=1", [])?;
    assert_eq!(detail(&fresh, id)?["photos"][0]["favorite"], true);
    Ok(())
}
