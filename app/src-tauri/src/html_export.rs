//! Ein Durchlauf erzeugt die bereinigten JPEGs für Vorschau, Größen und Ausgabe.
//! Der Webview erhält weder Originalpfade noch Zugriff auf das Zielverzeichnis.
pub(crate) mod agent;
mod gallery;
mod photos;
mod style;
#[cfg(test)]
mod tests;

use crate::{files, Language};
use anyhow::{ensure, Context, Result};
use base64::{prelude::BASE64_STANDARD, write::EncoderWriter};
use rusqlite::{params, Connection};
use serde::Deserialize;
use serde_json::{json, Value};
use std::{
    fs::{self, File},
    io::{self, BufWriter, Write},
    ops::Range,
    path::{Path, PathBuf},
    sync::LazyLock,
};
use style::Style;
use tempfile::{Builder, TempDir};

#[derive(Deserialize)]
#[serde(
    tag = "step",
    rename_all = "camelCase",
    rename_all_fields = "camelCase"
)]
pub enum Action {
    CheckCss {
        css: String,
    },
    Rows {
        ids: Vec<i64>,
        fields: Vec<String>,
    },
    Begin {
        options: Options,
    },
    Append {
        token: String,
        cards: Vec<Card>,
    },
    Preview {
        token: String,
        offset: usize,
        dark: bool,
    },
    Save {
        token: String,
        embedded: bool,
    },
    Discard {
        token: String,
    },
}

#[derive(Deserialize)]
pub struct Options {
    title: String,
    description: String,
    #[serde(default)]
    style: Style,
    facts: bool,
    mode: photos::Mode,
    resolution: u32,
    quality: u8,
    count: usize,
}

#[derive(Deserialize, serde::Serialize)]
pub struct Card {
    id: i64,
    title: String,
    subtitle: String,
    place: String,
    details: Vec<(String, String)>,
}

pub(super) struct Export {
    lang: Language,
    options: Options,
    cache: TempDir,
    entries: Vec<(Card, Range<usize>)>,
    photos: usize,
    missing: usize,
    redacted: bool,
    image_bytes: u64,
    embedded_bytes: u64,
}

const DATA_URL: &str = "data:image/jpeg;base64,";
const PAGE: usize = 6;

// Die Mineralnamen zur Auflösung der Kenndaten bleiben lokal. Keine
// Original-Importzeile, Fotoverweise oder privaten Notizen in der Abfrage.
fn rows(db: &Connection, ids: &[i64], fields: &[String], lang: Language) -> Result<Value> {
    let mut stmt = db.prepare_cached(
        "SELECT s.id,code,mineral,coalesce(name,''),coalesce(country,''),form,companions,place_id,
                kind,source,year,price,cents,currency,coalesce(l.provenance,'')
         FROM json_each(?) j JOIN active_specimen s ON s.id=j.value
         LEFT JOIN resolved_place p ON s.place_id=p.id
         LEFT JOIN specimen_label l ON l.specimen_id=s.id ORDER BY j.key",
    )?;
    let custom_ids: Vec<i64> = fields
        .iter()
        .filter_map(|key| key.strip_prefix("custom:")?.parse().ok())
        .collect();
    let custom_json = serde_json::to_string(&custom_ids)?;
    let mut custom = db.prepare_cached(
        "SELECT field_id,value FROM custom_value WHERE specimen_id=? AND field_id IN (SELECT value FROM json_each(?))",
    )?;
    let selected = |key| fields.iter().any(|field| field == key);
    let list = stmt.query_map([serde_json::to_string(ids)?], |row| {
        let id = row.get::<_, i64>(0)?;
        let text = |i| row.get::<_, String>(i);
        let private = |key, i| {
            if selected(key) { text(i) } else { Ok(String::new()) }
        };
        let mut values = serde_json::Map::new();
        if !custom_ids.is_empty() {
            let entries = custom.query_map(params![id, custom_json], |r| {
                Ok((r.get::<_, i64>(0)?.to_string(), Value::String(r.get(1)?)))
            })?;
            values = entries.collect::<rusqlite::Result<_>>()?;
        }
        let (cents, currency) = if selected("value") {
            (row.get::<_, Option<i64>>(12)?, text(13)?)
        } else {
            (None, "EUR".into())
        };
        Ok(json!({
            "id": id, "code": text(1)?, "mineral": text(2)?, "place": text(3)?, "country": text(4)?,
            "form": text(5)?, "companions": text(6)?, "placeId": row.get::<_, Option<i64>>(7)?,
            "kind": private("kind", 8)?, "source": private("source", 9)?, "year": private("year", 10)?,
            "price": private("price", 11)?, "cents": cents, "currency": currency,
            "provenance": private("provenance", 14)?, "customValues": values
        }))
    })?.collect::<rusqlite::Result<Vec<_>>>()?;
    ensure!(
        list.len() == ids.len(),
        lang.t(
            "Eine Stufe fehlt. Bitte die Liste neu öffnen.",
            "A specimen is missing. Please reopen the list."
        )
    );
    Ok(Value::Array(list))
}

fn has_path(text: &str) -> bool {
    static PATH: LazyLock<regex::Regex> = LazyLock::new(|| {
        // Doppelte Rückstriche kommen auch in Mineralformeln vor. Bei
        // UNC-Pfaden folgen ihnen ein Server und eine Freigabe.
        regex::Regex::new(concat!(
            r"(?i)(?:file|smb):[/\\]|\b[a-z]:[/\\]|(?:^|\W)\\\\[^/\\\s]+[/\\]\S",
            // Öffnende Klammern und Anführungszeichen. Kein Doppelpunkt
            // vor //, damit Links wie https://example.org erhalten bleiben.
            r#"|(?:^|[\s"'\p{Ps}\p{Pi}\p{Pf}<>=])//\S"#,
            r#"|(?:^|[\s"'\p{Ps}\p{Pi}\p{Pf}>=:])(?:~|\.{1,2})?[/\\][^/\\>\s]"#,
            // Nach < einen weiteren Trenner verlangen, um </span> zu erhalten.
            r"|<(?:~|\.{1,2})?[/\\][^<>\r\n/\\]+[/\\]",
        ))
        .unwrap()
    });
    PATH.is_match(text)
}

// Auch in Freitext können eingefügte Pfade stehen. Die ganze Zeile weglassen,
// damit bei Leerzeichen im Dateinamen keine Teile des Pfades übrig bleiben.
fn scrub(text: &mut String, redacted: &mut bool) {
    if text.lines().any(has_path) {
        *redacted = true;
        *text = text
            .lines()
            .filter(|line| !has_path(line))
            .collect::<Vec<_>>()
            .join("\n");
    }
}

impl Export {
    fn new(mut options: Options, lang: Language) -> Result<Self> {
        if let Style::Custom(css) = &options.style {
            style::check_css(css, lang)?;
        }
        ensure!(
            options.count > 0
                && (320..=3840).contains(&options.resolution)
                && (40..=100).contains(&options.quality)
        );
        let mut redacted = false;
        scrub(&mut options.title, &mut redacted);
        scrub(&mut options.description, &mut redacted);
        let mut builder = Builder::new();
        #[cfg(unix)]
        {
            use std::os::unix::fs::PermissionsExt;
            builder.permissions(fs::Permissions::from_mode(0o700));
        }
        let cache = builder.prefix("cj-").rand_bytes(16).tempdir()?;
        Ok(Self {
            lang,
            options,
            cache,
            entries: Vec::new(),
            photos: 0,
            missing: 0,
            redacted,
            image_bytes: 0,
            embedded_bytes: 0,
        })
    }

    fn token(&self) -> &str {
        self.cache.path().file_name().unwrap().to_str().unwrap()
    }

    fn append(&mut self, db: &Connection, cards: Vec<Card>) -> Result<()> {
        let paths = cards
            .iter()
            .map(|card| photos::select(db, card.id, self.options.mode))
            .collect::<Result<Vec<_>>>()?;
        self.append_selected(cards, paths)
    }

    fn append_selected(&mut self, cards: Vec<Card>, paths: Vec<Vec<PathBuf>>) -> Result<()> {
        ensure!(cards.len() == paths.len());
        ensure!(self.entries.len() + cards.len() <= self.options.count);
        for (mut card, images) in cards.into_iter().zip(paths) {
            scrub(&mut card.title, &mut self.redacted);
            scrub(&mut card.subtitle, &mut self.redacted);
            scrub(&mut card.place, &mut self.redacted);
            for (label, value) in &mut card.details {
                scrub(label, &mut self.redacted);
                scrub(value, &mut self.redacted);
            }
            card.details
                .retain(|(label, value)| !label.is_empty() && !value.is_empty());
            let first = self.photos;
            for path in images {
                let Ok(bytes) =
                    photos::encode(&path, self.options.resolution, self.options.quality)
                else {
                    self.missing += 1;
                    continue;
                };
                fs::write(self.cache.path().join(image_name(self.photos)), &bytes)?;
                self.photos += 1;
                self.image_bytes += bytes.len() as u64;
                self.embedded_bytes += DATA_URL.len() as u64 + (bytes.len() as u64).div_ceil(3) * 4;
            }
            self.entries.push((card, first..self.photos));
        }
        Ok(())
    }

    fn render<W: Write>(
        &self,
        out: &mut W,
        range: Range<usize>,
        preview_dark: Option<bool>,
        mut source: impl FnMut(&mut W, &str, &Path) -> Result<()>,
    ) -> Result<()> {
        let conf = &self.options;
        ensure!(self.entries.len() == conf.count);
        gallery::start(out, self.lang, conf, preview_dark)?;
        for index in range {
            let (card, images) = &self.entries[index];
            gallery::card(
                out,
                self.lang,
                card,
                index + 1,
                images.len(),
                &conf.style,
                |out, i| {
                    let name = image_name(images.start + i);
                    let path = self.cache.path().join(&name);
                    source(out, &name, &path)?;
                    // Die kleine Vorschaudatei soll im Browser genauso viel Platz
                    // einnehmen wie der Export, auch ohne Größenregeln im CSS.
                    if preview_dark.is_some() && !matches!(conf.style, Style::Fluent) {
                        return Ok(Some(image::image_dimensions(&path)?.0));
                    }
                    Ok(None)
                },
            )?;
        }
        gallery::end(out, self.lang, conf.facts)?;
        Ok(())
    }

    fn summary(&self) -> Result<Value> {
        // HTML einmal ohne src-Inhalte zählen. Beide Varianten verwenden dieselben JPEGs.
        #[derive(Default)]
        struct Counter(u64);
        impl Write for Counter {
            fn write(&mut self, buf: &[u8]) -> io::Result<usize> {
                self.0 += buf.len() as u64;
                Ok(buf.len())
            }
            fn flush(&mut self) -> io::Result<()> {
                Ok(())
            }
        }
        let mut html = Counter::default();
        let mut linked = self.image_bytes;
        self.render(&mut html, 0..self.entries.len(), None, |_, name, _| {
            linked += ("images-XXXXXXXX/".len() + name.len()) as u64;
            Ok(())
        })?;
        let without = self.entries.iter().filter(|(_, r)| r.is_empty()).count();
        Ok(json!({
            "photos":self.photos, "missing":self.missing, "without":without, "redacted":self.redacted,
            "embedded":html.0 + self.embedded_bytes, "linked":html.0 + linked, "pageSize":PAGE
        }))
    }

    fn preview(&self, offset: usize, dark: bool) -> Result<String> {
        ensure!(offset < self.entries.len());
        let mut html = Vec::new();
        self.render(
            &mut html,
            offset..(offset + PAGE).min(self.entries.len()),
            Some(dark),
            |out, _, path| embed(out, photos::encode(path, 640, 84)?.as_slice()),
        )?;
        Ok(String::from_utf8(html)?)
    }

    fn save(&self, path: &Path, embedded: bool) -> Result<Value> {
        let mut file = files::new_file(path)?;
        // Nur neu angelegte Ziele verwenden. Bei Abbruch oder Schreibfehler
        // räumt TempDir ausschließlich das neue Bildverzeichnis wieder auf.
        let folder = if !embedded && self.photos > 0 {
            Some(
                Builder::new()
                    .prefix("images-")
                    .rand_bytes(8)
                    .tempdir_in(path.parent().unwrap())?,
            )
        } else {
            None
        };
        let folder_name = folder.as_ref().map(|dir| {
            dir.path()
                .file_name()
                .unwrap()
                .to_string_lossy()
                .into_owned()
        });
        {
            let mut out = BufWriter::new(&mut file);
            self.render(
                &mut out,
                0..self.entries.len(),
                None,
                |out, name, source| {
                    let mut jpeg = File::open(source)?;
                    if let (Some(dir), Some(prefix)) = (&folder, &folder_name) {
                        let mut target = File::create_new(dir.path().join(name))?;
                        io::copy(&mut jpeg, &mut target)?;
                        write!(out, "{prefix}/{name}")?;
                        Ok(())
                    } else {
                        embed(out, jpeg)
                    }
                },
            )?;
            out.flush()?;
        }
        file.persist_noclobber(path)?;
        if let Some(dir) = folder {
            let _ = dir.keep();
        }
        Ok(json!({"path":path,"folder":folder_name}))
    }
}

fn image_name(index: usize) -> String {
    format!("{:06}.jpg", index + 1)
}

// Auch bei vielen großen Bildern nur einen kleinen Block im Speicher halten.
fn embed(out: &mut impl Write, mut jpeg: impl io::Read) -> Result<()> {
    out.write_all(DATA_URL.as_bytes())?;
    let mut encoder = EncoderWriter::new(out, &BASE64_STANDARD);
    io::copy(&mut jpeg, &mut encoder)?;
    encoder.finish()?;
    Ok(())
}

impl Action {
    pub(super) fn execute(
        self,
        db: &Connection,
        state: &mut Option<Export>,
        lang: Language,
    ) -> Result<Value> {
        use Action::*;
        let current = |token: &str| state.as_ref().is_some_and(|job| job.token() == token);
        let expired = lang.t(
            "Bitte die Vorschau neu erstellen.",
            "Please regenerate the preview.",
        );
        match self {
            CheckCss { css } => {
                style::check_css(&css, lang)?;
                Ok(Value::Bool(true))
            }
            Rows { ids, fields } => rows(db, &ids, &fields, lang),
            Begin { options } => {
                let job = Export::new(options, lang)?;
                let token = json!(job.token());
                *state = Some(job);
                Ok(token)
            }
            Append { token, cards } => {
                let job = state
                    .as_mut()
                    .filter(|job| job.token() == token)
                    .context(expired)?;
                job.append(db, cards)?;
                if job.entries.len() == job.options.count {
                    job.summary()
                } else {
                    Ok(Value::Null)
                }
            }
            Preview {
                token,
                offset,
                dark,
            } => {
                let job = state
                    .as_ref()
                    .filter(|job| job.token() == token)
                    .context(expired)?;
                Ok(json!(job.preview(offset, dark)?))
            }
            Save { token, embedded } => {
                let job = state
                    .as_ref()
                    .filter(|job| job.token() == token)
                    .context(expired)?;
                let Some(mut path) = rfd::FileDialog::new()
                    .add_filter("HTML", &["html"])
                    .set_file_name(lang.t("Mineralien.html", "Minerals.html"))
                    .save_file()
                else {
                    return Ok(Value::Null);
                };
                if !path
                    .extension()
                    .is_some_and(|ext| ext.eq_ignore_ascii_case("html"))
                {
                    path.add_extension("html");
                }
                let result = job.save(&path, embedded)?;
                *state = None;
                Ok(result)
            }
            Discard { token } => {
                if current(&token) {
                    *state = None;
                }
                Ok(Value::Null)
            }
        }
    }
}
