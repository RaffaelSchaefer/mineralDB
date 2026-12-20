use anyhow::{bail, ensure, Context, Result};
use rusqlite::{Connection, OpenFlags};
use std::io::{Cursor, Write};
use std::path::{Path, PathBuf};
use tempfile::NamedTempFile;

fn new_file(path: &Path) -> Result<NamedTempFile> {
    ensure!(
        !path.exists(),
        "Der Dateiname ist schon vergeben. Bitte einen neuen Namen wählen."
    );
    Ok(NamedTempFile::new_in(
        path.parent().context("Kein Zielordner")?,
    )?)
}

pub fn backup(db: &Connection, path: &Path) -> Result<()> {
    let file = new_file(path)?;
    db.backup("main", file.path(), None)?;
    file.persist_noclobber(path)?;
    Ok(())
}

pub fn restore(db: &mut Connection, path: &Path, folder: &Path) -> Result<PathBuf> {
    let source = Connection::open_with_flags(path, OpenFlags::SQLITE_OPEN_READ_ONLY)?;
    source.execute_batch("PRAGMA trusted_schema=OFF;BEGIN")?;
    let version: i64 = source.query_row("PRAGMA user_version", [], |row| row.get(0))?;
    ensure!(
        (1..=4).contains(&version)
            && source.query_row("PRAGMA integrity_check", [], |r| r.get::<_, String>(0))? == "ok",
        "Keine gültige Sicherung für Crystal journey."
    );
    let mut schema =
        source.prepare("SELECT name,sql FROM sqlite_schema WHERE sql IS NOT NULL ORDER BY name")?;
    // Vergleiche mit dem unveränderten Schema der jeweiligen Sicherungsversion.
    let expected = Connection::open_in_memory()?;
    expected.execute_batch(include_str!("schema.sql"))?;
    if version >= 3 {
        expected.execute_batch(include_str!("trash.sql"))?;
    }
    if version >= 4 {
        expected.execute_batch(include_str!("photo_settings.sql"))?;
    }
    let mut current = expected
        .prepare("SELECT name,sql FROM sqlite_schema WHERE sql IS NOT NULL ORDER BY name")?;
    let read = |s: &mut rusqlite::Statement| -> rusqlite::Result<Vec<(String, String)>> {
        s.query_map([], |r| Ok((r.get(0)?, r.get(1)?)))?.collect()
    };
    ensure!(
        read(&mut schema)? == read(&mut current)?,
        "Die Tabellen der Sicherung passen nicht zu Crystal journey."
    );
    drop(current);
    ensure!(
        !source.prepare("PRAGMA foreign_key_check")?.exists([])?,
        "Die Sicherung enthält ungültige Verweise."
    );
    let safety = folder.join(format!("Vor-Wiederherstellung-{}.sqlite", stamp()));
    backup(db, &safety)?;
    let restore = rusqlite::backup::Backup::new(&source, db)?;
    restore.run_to_completion(512, std::time::Duration::from_millis(1), None)?;
    drop(restore);
    crate::catalog::migrate(db)?;
    Ok(safety)
}

pub fn stamp() -> u128 {
    std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .unwrap_or_default()
        .as_millis()
}

/// Tabellenprogramme rechnen Felder aus, die wie eine Formel beginnen.
fn plain(mut field: String) -> String {
    if field.trim_start().starts_with(['=', '+', '-', '@']) {
        field.insert(0, '\'');
    }
    field
}

/// Liste der Fotos, die der Fotoindex keiner Stufe zuordnen konnte.
pub fn unassigned(path: &Path, rows: &[crate::index::Unassigned]) -> Result<()> {
    let mut file = new_file(path)?;
    file.write_all(&[0xef, 0xbb, 0xbf])?;
    let mut writer = csv::WriterBuilder::new()
        .delimiter(b';')
        .from_writer(&mut file);
    writer.write_record(["Datei", "Grund", "Mögliche Stufen"])?;
    for row in rows {
        writer.write_record(row.clone().map(plain))?;
    }
    writer.flush()?;
    drop(writer);
    file.persist_noclobber(path)?;
    Ok(())
}

pub fn export(db: &Connection, path: &Path, ids: &[i64]) -> Result<()> {
    let mut file = new_file(path)?;
    file.write_all(&[0xef, 0xbb, 0xbf])?;
    let mut writer = csv::WriterBuilder::new()
        .delimiter(b';')
        .from_writer(&mut file);
    writer.write_record([
        "Nummer",
        "Mineral",
        "Fundort",
        "Land",
        "Ausbildung",
        "Paragenese",
        "Erwerb",
        "Quelle",
        "Jahr",
        "Kauf-/Tauschpreis",
        "Wert",
        "Währung",
        "Fotopfade",
    ])?;
    let mut stmt=db.prepare("SELECT code,mineral,coalesce(name,''),coalesce(country,''),form,companions,kind,source,year,price,
        CASE WHEN cents IS NULL THEN '' ELSE replace(printf('%.2f',cents/100.0),'.',',') END,currency,
        coalesce((SELECT group_concat(path,char(10)) FROM visible_photo WHERE specimen_id=s.id),'')
        FROM json_each(?) j JOIN active_specimen s ON j.value=s.id LEFT JOIN resolved_place p ON s.place_id=p.id ORDER BY j.key")?;
    let mut rows = stmt.query([serde_json::to_string(ids)?])?;
    while let Some(row) = rows.next()? {
        let fields = (0..13)
            .map(|i| row.get(i).map(plain))
            .collect::<rusqlite::Result<Vec<_>>>()?;
        writer.write_record(fields)?;
    }
    writer.flush()?;
    drop(writer);
    file.persist_noclobber(path)?;
    Ok(())
}

pub fn image(path: &Path, thumb: bool) -> Result<Vec<u8>> {
    use image::{ImageDecoder, ImageFormat, ImageReader};
    let reader = ImageReader::open(path)
        .context("Fotodatei nicht gefunden oder nicht lesbar")?
        .with_guessed_format()?;
    if !matches!(
        reader.format(),
        Some(ImageFormat::Png | ImageFormat::Jpeg | ImageFormat::WebP)
    ) {
        bail!("Dieses Fotoformat wird nicht unterstützt.")
    }
    let mut decoder = reader.into_decoder()?;
    let orientation = decoder.orientation()?;
    let mut img = image::DynamicImage::from_decoder(decoder)?;
    img.apply_orientation(orientation);
    let max = if thumb { 480 } else { 2200 };
    let mut out = Cursor::new(Vec::new());
    img.thumbnail(max, max)
        .to_rgb8()
        .write_to(&mut out, ImageFormat::Jpeg)?;
    Ok(out.into_inner())
}
