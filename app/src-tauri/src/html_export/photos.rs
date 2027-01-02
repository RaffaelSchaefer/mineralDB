use anyhow::{ensure, Result};
use image::{codecs::jpeg::JpegEncoder, DynamicImage, ImageDecoder, ImageReader, Limits};
use rmcp::schemars;
use rusqlite::{params, Connection};
use serde::Deserialize;
use std::path::{Path, PathBuf};

#[derive(
    Clone, Copy, Debug, Default, Deserialize, serde::Serialize, PartialEq, Eq, schemars::JsonSchema,
)]
#[serde(rename_all = "camelCase")]
#[schemars(inline)]
pub(super) enum Mode {
    #[default]
    First,
    Favorites,
    Visible,
    None,
}

pub(super) fn select(db: &Connection, id: i64, mode: Mode) -> Result<Vec<PathBuf>> {
    if mode == Mode::None {
        return Ok(Vec::new());
    }
    // „Ausgeblendete Fotos anzeigen“ gilt nur in der App. Die Reihenfolge
    // entspricht dem Titelbild der Liste, auch wenn kein Favorit gesetzt ist.
    let mut stmt = db.prepare_cached(
        "SELECT path FROM active_photo WHERE specimen_id=? AND hidden=0 AND (NOT ? OR favorite)
         ORDER BY favorite DESC,id LIMIT ?",
    )?;
    let limit = if mode == Mode::First { 1 } else { -1 };
    let paths = stmt.query_map(params![id, mode == Mode::Favorites, limit], |row| {
        row.get::<_, String>(0).map(PathBuf::from)
    })?;
    Ok(paths.collect::<rusqlite::Result<_>>()?)
}

pub(super) fn encode(path: &Path, resolution: u32, quality: u8) -> Result<Vec<u8>> {
    ensure!((320..=3840).contains(&resolution) && (40..=100).contains(&quality));
    let metadata = path.metadata()?;
    ensure!(metadata.is_file() && metadata.len() <= 128 * 1024 * 1024);
    let mut limits = Limits::default();
    limits.max_image_width = Some(16384);
    limits.max_image_height = Some(16384);
    limits.max_alloc = Some(256 * 1024 * 1024);
    let mut reader = ImageReader::open(path)?.with_guessed_format()?;
    reader.limits(limits.clone());
    let mut decoder = reader.into_decoder()?;
    limits.reserve(decoder.total_bytes())?;
    let orientation = decoder.orientation()?;
    let mut image = DynamicImage::from_decoder(decoder)?;
    if image.color().has_alpha() {
        // Vor dem Verkleinern auf Weiß setzen, damit unsichtbare Farbwerte
        // transparenter PNGs und WebPs auch im JPEG unsichtbar bleiben.
        let mut white =
            image::RgbaImage::from_pixel(image.width(), image.height(), image::Rgba([255; 4]));
        image::imageops::overlay(&mut white, &image, 0, 0);
        image = DynamicImage::ImageRgba8(white);
    }
    if image.width().max(image.height()) > resolution {
        image = image.thumbnail(resolution, resolution);
    }
    image.apply_orientation(orientation);
    // Auch kleine JPEGs neu aus Pixeln aufbauen, ohne EXIF, GPS oder Vorschaubild.
    let mut bytes = Vec::new();
    JpegEncoder::new_with_quality(&mut bytes, quality).encode_image(&image.into_rgb8())?;
    Ok(bytes)
}

#[cfg(test)]
mod tests {
    use super::*;
    use image::{codecs::jpeg::JpegDecoder, ImageEncoder};
    use std::{fs, io::Cursor};

    #[test]
    fn modes_ignore_hidden_photos_and_trash_even_when_shown() -> Result<()> {
        let db = crate::catalog::open(Path::new(":memory:"))?;
        db.execute_batch(
            "UPDATE photo_preferences SET show_hidden=1;
             INSERT INTO specimen(id,code,sort_key,mineral,form,companions,kind,source,year,price,currency,photo_ref)
             VALUES(1,'A','A','Quarz','','','','','','','EUR',0);
             INSERT INTO photo(specimen_id,path,favorite,hidden)
             VALUES(1,'hidden',1,1),(1,'ordinary',0,0),(1,'star',1,0),(1,'star2',1,0),(1,'last',0,0);",
        )?;
        let paths = |names: &[&str]| names.iter().map(PathBuf::from).collect::<Vec<_>>();
        assert_eq!(select(&db, 1, Mode::First)?, paths(&["star"]));
        assert_eq!(select(&db, 1, Mode::Favorites)?, paths(&["star", "star2"]));
        assert_eq!(
            select(&db, 1, Mode::Visible)?,
            paths(&["star", "star2", "ordinary", "last"])
        );
        assert!(select(&db, 1, Mode::None)?.is_empty());
        db.execute("UPDATE photo SET favorite=0 WHERE hidden=0", [])?;
        assert_eq!(select(&db, 1, Mode::First)?, paths(&["ordinary"]));
        assert!(select(&db, 1, Mode::Favorites)?.is_empty());
        db.execute("INSERT INTO trash VALUES(1,1,2)", [])?;
        assert!(select(&db, 1, Mode::Visible)?.is_empty());
        Ok(())
    }

    #[test]
    fn jpeg_keeps_orientation_but_removes_exif_and_gps() -> Result<()> {
        // TIFF mit Orientierung 6 und GPS-IFD ab Byte 38 (51°30' N, 7°15' E).
        let mut exif = vec![
            b'I', b'I', 42, 0, 8, 0, 0, 0, 2, 0, // IFD0
            0x12, 1, 3, 0, 1, 0, 0, 0, 6, 0, 0, 0, // Orientation
            0x25, 0x88, 4, 0, 1, 0, 0, 0, 38, 0, 0, 0, // GPSInfo
            0, 0, 0, 0, 4, 0, // Ende IFD0, 4 GPS-Einträge
            1, 0, 2, 0, 2, 0, 0, 0, b'N', 0, 0, 0, // GPSLatitudeRef
            2, 0, 5, 0, 3, 0, 0, 0, 92, 0, 0, 0, // GPSLatitude
            3, 0, 2, 0, 2, 0, 0, 0, b'E', 0, 0, 0, // GPSLongitudeRef
            4, 0, 5, 0, 3, 0, 0, 0, 116, 0, 0, 0, // GPSLongitude
            0, 0, 0, 0,
        ];
        for value in [51u32, 30, 0, 7, 15, 0] {
            exif.extend(value.to_le_bytes());
            exif.extend(1u32.to_le_bytes());
        }
        let mut original = Vec::new();
        let mut encoder = JpegEncoder::new(&mut original);
        encoder.set_exif_metadata(exif.clone())?;
        encoder.encode_image(&image::RgbImage::new(32, 16))?;
        assert_eq!(
            JpegDecoder::new(Cursor::new(&original))?.exif_metadata()?,
            Some(exif)
        );
        let folder = tempfile::tempdir()?;
        let path = folder.path().join("private.jpg");
        fs::write(&path, &original)?;
        let exported = encode(&path, 800, 82)?;
        let mut jpeg = JpegDecoder::new(Cursor::new(&exported))?;
        assert_eq!(jpeg.dimensions(), (16, 32));
        assert!(jpeg.exif_metadata()?.is_none());
        assert_eq!(fs::read(path)?, original);
        Ok(())
    }

    #[test]
    fn downscales_and_flattens_transparency_on_white() -> Result<()> {
        let folder = tempfile::tempdir()?;
        let path = folder.path().join("transparent.png");
        image::RgbaImage::from_pixel(800, 400, image::Rgba([255, 0, 0, 0])).save(&path)?;
        let bytes = encode(&path, 320, 90)?;
        let image = image::load_from_memory(&bytes)?.into_rgb8();
        assert_eq!(image.dimensions(), (320, 160));
        assert!(image.get_pixel(10, 10).0.iter().all(|v| *v >= 250));
        assert_ne!(bytes, encode(&path, 320, 40)?);
        assert!(encode(&path, 0, 80).is_err());
        assert!(encode(&path, 800, 101).is_err());
        Ok(())
    }
}
