use crate::{custom_fields, index, mcp, proposals, Language};
use anyhow::{anyhow, bail, ensure, Context, Result};
use rusqlite::{Connection, OpenFlags};
use rust_xlsxwriter::{
    ExcelDateTime, Format, FormatAlign, IgnoreError, Workbook, Worksheet, XlsxError,
};
use std::collections::HashSet;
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

fn save_bytes(mut path: PathBuf, extension: &str, bytes: &[u8]) -> Result<PathBuf> {
    if !path
        .extension()
        .is_some_and(|ext| ext.eq_ignore_ascii_case(extension))
    {
        path.add_extension(extension);
    }
    let mut file = new_file(&path)?;
    file.write_all(bytes)?;
    file.persist_noclobber(&path)?;
    Ok(path)
}

pub fn save_pdf(path: PathBuf, bytes: &[u8]) -> Result<()> {
    save_bytes(path, "pdf", bytes).map(|_| ())
}

pub fn save_design(path: PathBuf, document: &serde_json::Value) -> Result<PathBuf> {
    save_bytes(path, "json", &serde_json::to_vec_pretty(document)?)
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
        (1..=crate::catalog::SCHEMA_VERSION).contains(&version)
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
    if version >= 5 {
        expected.execute_batch(include_str!("atlas.sql"))?;
    }
    if version >= 6 {
        expected.execute_batch(include_str!("locations.sql"))?;
    }
    if version >= 7 {
        expected.execute_batch(include_str!("label_data.sql"))?;
    }
    if version >= 8 {
        expected.execute_batch(include_str!("custom_fields.sql"))?;
    }
    if version >= 9 {
        expected.execute_batch(include_str!("specimen_ids.sql"))?;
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

    // Erst nach Prüfung und Sicherheitskopie, aber vor dem ersten neuen Datensatz.
    // Bei einem Fehler darf die neue Sammlung niemals mit alten Freigaben starten.
    let _grant = mcp::lock_grant(folder)?;
    for flag in [
        mcp::ENABLED,
        mcp::SUGGEST,
        mcp::ACQUISITION,
        mcp::CUSTOM_FIELDS,
    ] {
        crate::mark(&folder.join(flag), false)?;
    }
    let inbox = folder.join(proposals::INBOX);
    if inbox.try_exists()? {
        std::fs::rename(inbox, safety.with_extension(proposals::INBOX))?;
    }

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

/// Schreibt die Arbeitsmappe zeilenweise. Auch bei einer ganzen Sammlung
/// bleibt der Speicherbedarf gering und erst die fertige Datei wird sichtbar.
fn workbook(
    path: &Path,
    name: &str,
    columns: &[(&str, u16)],
    write_rows: impl FnOnce(&mut Worksheet, &[Format; 2]) -> Result<u32>,
) -> Result<()> {
    let mut file = new_file(path)?;
    let mut book = Workbook::new();
    let sheet = book.add_worksheet_with_constant_memory()?;
    sheet
        .set_name(name)?
        .set_tab_color(0x0F6CBD)
        .set_row_height(0, 25)?
        .set_landscape()
        .set_print_fit_to_pages(1, 0)
        .set_repeat_rows(0, 0)?;
    let header = Format::new()
        .set_bold()
        .set_font_color(0xFFFFFF)
        .set_background_color(0x115EA3)
        .set_align(FormatAlign::VerticalCenter);
    for (col, &(label, width)) in columns.iter().enumerate() {
        sheet
            .set_column_width(col as u16, width)?
            .write_string_with_format(0, col as u16, label, &header)?;
    }
    let body = Format::new().set_align(FormatAlign::Top).set_text_wrap();
    let formats = [body.clone().set_background_color(0xEFF6FC), body];
    let last = write_rows(sheet, &formats).map_err(|error| match error.downcast_ref() {
        Some(XlsxError::MaxStringLengthExceeded) => {
            anyhow!("Ein Feld ist zu lang für Excel. Eine Zelle darf höchstens 32.767 Zeichen enthalten.")
        }
        Some(XlsxError::RowColumnLimitError) => {
            anyhow!("Zu viele Zeilen für Excel. Bitte höchstens 1.048.575 Einträge auswählen.")
        }
        _ => error,
    })?;
    sheet.autofilter(0, 0, last, columns.len() as u16 - 1)?;
    book.save_to_writer(&mut file)?;
    file.persist_noclobber(path)?;
    Ok(())
}

/// Liste der Fotos, die der Fotoindex keiner Stufe zuordnen konnte.
pub fn unassigned(path: &Path, rows: &[index::Unassigned]) -> Result<()> {
    unassigned_in(path, rows, Language::default())
}

pub fn unassigned_in(path: &Path, rows: &[index::Unassigned], lang: Language) -> Result<()> {
    let columns = [
        (lang.t("Datei", "File"), 65),
        (lang.t("Grund", "Reason"), 30),
        (lang.t("Mögliche Stufen", "Possible specimens"), 60),
    ];
    let name = lang.unassigned_photos();
    workbook(path, name, &columns, |sheet, formats| {
        sheet.set_freeze_panes(1, 0)?;
        for (i, [file, reason, candidates]) in rows.iter().enumerate() {
            let n = i as u32 + 1;
            // Die Sprache kann sich seit dem Indexlauf geändert haben.
            let reason = match (lang, reason.as_str()) {
                (Language::En, index::UNKNOWN_NUMBER) => "No specimen with this number",
                (Language::En, index::DUPLICATE_NUMBER) => "Duplicate specimen number",
                (_, original) => original,
            };
            let fields = [file.as_str(), reason, candidates.as_str()];
            sheet.write_row_with_format(n, 0, fields, &formats[n as usize % 2])?;
        }
        Ok(rows.len() as u32)
    })
}

pub fn export(db: &Connection, path: &Path, ids: &[i64]) -> Result<()> {
    export_in(db, path, ids, Language::default())
}

pub fn export_in(db: &Connection, path: &Path, ids: &[i64], lang: Language) -> Result<()> {
    let mut columns = vec![
        (lang.t("Nummer", "Number"), 22),
        ("Mineral", 23),
        (lang.t("Fundort", "Locality"), 48),
        (lang.t("Land", "Country"), 20),
        (lang.t("Ausbildung", "Habit"), 38),
        (lang.t("Paragenese", "Associated minerals"), 38),
        (lang.t("Erwerb", "Acquisition"), 15),
        (lang.t("Quelle", "Source"), 30),
        (lang.t("Jahr", "Year"), 10),
        (lang.t("Kauf-/Tauschpreis", "Purchase or trade price"), 24),
        (lang.t("Wert", "Value"), 21),
        (lang.t("Währung", "Currency"), 13),
        (lang.t("Fotopfade", "Photo paths"), 65),
    ];
    let standard = columns.len();
    let fields = custom_fields::fields(db)?;
    ensure!(
        standard + fields.len() <= 16_384,
        lang.t(
            "Excel unterstützt höchstens 16.384 Spalten.",
            "Excel supports up to 16,384 columns."
        )
    );
    // Ein eigener Feldname kann z. B. auch „Quelle“ lauten. Überschriften
    // müssen selbst nach dem Anfügen der Einheit voneinander unterscheidbar sein.
    let mut names: HashSet<_> = columns
        .iter()
        .map(|(name, _)| name.to_lowercase())
        .collect();
    let mut headers = Vec::new();
    for field in &fields {
        let mut header = field.name.clone();
        if !field.unit.is_empty() {
            header.push_str(&format!(" ({})", field.unit));
        }
        if !names.insert(header.to_lowercase()) {
            let prefix = lang.t("Eigenes Feld", "Custom field");
            let base = format!("{prefix} – {header}");
            header = base.clone();
            let mut n = 2;
            while !names.insert(header.to_lowercase()) {
                header = format!("{base} ({n})");
                n += 1;
            }
        }
        let width = match field.kind.as_str() {
            "multiline" => 55,
            "text" => 30,
            _ => 18,
        };
        headers.push((header, width));
    }
    columns.extend(headers.iter().map(|(header, width)| {
        (
            header.as_str(),
            (header.chars().count() as u16 + 4).clamp(*width, 65),
        )
    }));
    workbook(path, lang.minerals(), &columns, |sheet, formats| {
        // Die Nummer bleibt auch rechts bei den Werten und Fotopfaden sichtbar.
        sheet.set_freeze_panes(1, 1)?;
        let years = formats.clone().map(|f| f.set_align(FormatAlign::Center));
        let dates = formats
            .clone()
            .map(|f| f.set_num_format(lang.t("dd.mm.yyyy", "yyyy-mm-dd")));
        let amounts = formats.clone().map(|f| {
            f.set_num_format("#,##0.00")
                .set_align(FormatAlign::Right)
                .set_indent(1)
        });
        let mut stmt = db.prepare(
            "SELECT code,mineral,coalesce(name,''),coalesce(country,''),form,companions,
                    kind,source,year,price,cents,currency,
                    coalesce((SELECT group_concat(path,char(10) ORDER BY favorite DESC,id)
                              FROM visible_photo WHERE specimen_id=s.id),''), s.id
             FROM json_each(?) j JOIN active_specimen s ON j.value=s.id
             LEFT JOIN resolved_place p ON s.place_id=p.id ORDER BY j.key",
        )?;
        let mut rows = stmt.query([serde_json::to_string(ids)?])?;
        let mut n = 0;
        while let Some(row) = rows.next()? {
            n += 1;
            let stripe = n as usize % 2;
            let format = &formats[stripe];
            let text = |col| row.get::<_, String>(col);
            // Alle Freitexte, auch Nummern mit führenden Nullen und Eingaben
            // wie „=1+2“, bleiben unverändert als Text in der Arbeitsmappe.
            for col in (0..standard).filter(|&i| i != 8 && i != 10) {
                sheet.write_string_with_format(n, col as u16, text(col)?, format)?;
            }
            let year = text(8)?;
            if let Ok(year @ 1000..=9999) = year.parse::<u16>() {
                sheet.write_number_with_format(n, 8, year, &years[stripe])?;
            } else {
                sheet.write_string_with_format(n, 8, year, format)?;
            }
            match row.get::<_, Option<i64>>(10)? {
                None => sheet.write_blank(n, 10, format)?,
                // Excel speichert höchstens 15 signifikante Stellen als Zahl.
                Some(cents) if cents >= 1_000_000_000_000_000 => sheet.write_string_with_format(
                    n,
                    10,
                    format!("{},{:02}", cents / 100, cents % 100),
                    format,
                )?,
                Some(cents) => {
                    sheet.write_number_with_format(n, 10, cents as f64 / 100.0, &amounts[stripe])?
                }
            };
            if fields.is_empty() {
                continue;
            }
            let values = custom_fields::values(db, row.get(standard)?)?;
            for (index, field) in fields.iter().enumerate() {
                let col = (standard + index) as u16;
                let Some(value) = values.get(&field.id) else {
                    sheet.write_blank(n, col, format)?;
                    continue;
                };
                match field.kind.as_str() {
                    "number" => {
                        sheet.write_number_with_format(n, col, value.parse::<f64>()?, format)?
                    }
                    // Excel kann ältere Daten nur als Text verlustfrei darstellen.
                    "date" if value.as_str() >= "1900-01-01" => sheet.write_datetime_with_format(
                        n,
                        col,
                        &ExcelDateTime::parse_from_str(value)?,
                        &dates[stripe],
                    )?,
                    _ => sheet.write_string_with_format(n, col, value, format)?,
                };
            }
        }
        if n > 0 {
            sheet.ignore_error_range(1, 0, n, 0, IgnoreError::NumberStoredAsText)?;
        }
        Ok(n)
    })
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
