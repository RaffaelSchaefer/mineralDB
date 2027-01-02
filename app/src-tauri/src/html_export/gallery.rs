use super::{Card, Options};
use crate::Language;
use std::io::{self, Write};

fn escape(value: &str) -> String {
    value
        .replace('&', "&amp;")
        .replace('<', "&lt;")
        .replace('>', "&gt;")
        .replace('"', "&quot;")
        .replace('\'', "&#39;")
}

pub(super) fn start(
    out: &mut impl Write,
    lang: Language,
    options: &Options,
    preview_dark: Option<bool>,
) -> io::Result<()> {
    let Options {
        title,
        description,
        count,
        ..
    } = options;
    // In der Vorschau gilt die App-Einstellung, beim Öffnen die des Browsers.
    let dark_media = match preview_dark {
        Some(true) => "all",
        Some(false) => "not all",
        None => "(prefers-color-scheme: dark)",
    };
    let title = if title.trim().is_empty() {
        lang.t("Mineralienkabinett", "Mineral cabinet").to_owned()
    } else {
        escape(title)
    };
    let unit = if *count == 1 {
        lang.t("Stufe", "specimen")
    } else {
        lang.t("Stufen", "specimens")
    };
    write!(
        out,
        r#"<!doctype html>
<html lang="{}">
<head>
<meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; base-uri 'none'; form-action 'none'; img-src 'self' data: file:; style-src 'unsafe-inline'">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="referrer" content="no-referrer">
<meta http-equiv="x-dns-prefetch-control" content="off">
<title>{title}</title>
<style>{}</style>
<style media="{dark_media}">
  :root {{
    color-scheme: dark;
    --canvas: #1f1f1f;
    --surface: #292929;
    --ink: #fff;
    --secondary: #d6d6d6;
    --muted: #adadad;
    --line: #525252;
    --neutral: #383838;
    --accent: #479ef5;
    --badge: #082338;
    --badge-ink: #62abf5;
    --shadow: 0 0 2px #0000003d, 0 2px 4px #00000047;
  }}
</style>
</head>
<body>
<header>
<div><div class="heading"><h1>{title}</h1><span>{count} {unit}</span></div>"#,
        lang.t("de", "en"),
        include_str!("gallery.css"),
    )?;
    if !description.is_empty() {
        write!(out, "<p>{}</p>", escape(description))?;
    }
    writeln!(out, "</div>")?;
    if *count > 1 {
        write!(
            out,
            r#"<fieldset>
<legend class="sr">{}</legend>
<label><input type="radio" name="view" checked><span>
<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="2.5" y="4" width="19" height="16" rx="2.5"/><path d="M12 4v16m3-11h3.5M15 12h3.5M15 15h2"/></svg>
{}</span></label>
<label><input type="radio" name="view" id="grid"><span>
<svg viewBox="0 0 24 24" aria-hidden="true">
<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/>
<rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/></svg>
{}</span></label>
</fieldset>"#,
            lang.t("Ansicht", "View"),
            lang.t("Ausstellung", "Exhibition"),
            lang.t("Raster", "Grid"),
        )?;
    }
    writeln!(out, "</header><main>")
}

pub(super) fn card<W: Write>(
    out: &mut W,
    lang: Language,
    card: &Card,
    index: usize,
    photos: usize,
    mut source: impl FnMut(&mut W, usize) -> anyhow::Result<()>,
) -> anyhow::Result<()> {
    let title = if card.title.is_empty() && card.subtitle.is_empty() {
        format!("{} {index}", lang.t("Stufe", "Specimen"))
    } else if card.title.is_empty() {
        escape(&card.subtitle)
    } else {
        escape(&card.title)
    };
    write!(out, "<article>")?;
    if photos > 0 {
        // Nur vom Export erzeugte URLs. Auch beim Vergrößern bleibt jedes JPEG
        // genau einmal im Dokument, selbst bei eingebetteten Fotos.
        write!(
            out,
            r#"<figure><div popover id="photo-{index}"><button type="button" popovertarget="photo-{index}"><img src=""#
        )?;
        source(out, 0)?;
        write!(
            out,
            r#"" alt="{title}" loading="lazy">
<span class="zoom"><span class="sr">
<span class="expand">{}</span><span class="collapse">{}</span></span>
<svg viewBox="0 0 24 24" aria-hidden="true">
<path class="expand" d="M4 10V4h6m4 0h6v6m0 4v6h-6m-4 0H4v-6"/>
<path class="collapse" d="M4 4l16 16M4 20 20 4"/></svg></span>"#,
            lang.t("Ganzes Foto", "Full photo"),
            lang.t("Schließen", "Close"),
        )?;
        if photos > 1 {
            write!(
                out,
                r#"<span class="count">{photos} {}</span>"#,
                lang.t("Fotos", "photos")
            )?;
        }
        write!(out, "</button>")?;
        for i in 1..photos {
            write!(out, "<img src=\"")?;
            source(out, i)?;
            write!(
                out,
                r#"" alt="{title} – {} {}" loading="lazy">"#,
                lang.t("Foto", "Photo"),
                i + 1,
            )?;
        }
        write!(out, "</div></figure>")?;
    }
    write!(out, "<div><h2>{title}")?;
    if !card.title.is_empty() && !card.subtitle.is_empty() {
        write!(out, " <small>{}</small>", escape(&card.subtitle))?;
    }
    write!(out, "</h2>")?;
    if !card.place.is_empty() {
        write!(
            out,
            r#"<p class="place"><svg viewBox="0 0 24 24" aria-hidden="true">
<path d="M21 10c0 6-9 12-9 12S3 16 3 10a9 9 0 0 1 18 0Z"/><circle cx="12" cy="10" r="3"/></svg><span><span class="sr">{} </span>{}</span></p>"#,
            lang.t("Fundort", "Locality"),
            escape(&card.place),
        )?;
    }
    if !card.details.is_empty() {
        write!(out, "<dl>")?;
        for (label, value) in &card.details {
            write!(
                out,
                "<div><dt>{}</dt><dd>{}</dd></div>",
                escape(label),
                escape(value)
            )?;
        }
        write!(out, "</dl>")?;
    }
    writeln!(out, "</div></article>")?;
    Ok(())
}

pub(super) fn end(out: &mut impl Write, lang: Language, facts: bool) -> io::Result<()> {
    writeln!(out, "</main>")?;
    if facts {
        write!(
            out,
            r#"<footer>{} <a href="https://creativecommons.org/licenses/by-sa/4.0/">CC BY-SA 4.0</a>).
Handbook of Mineralogy, U.S. National Park Service, CIAAW.
<a href="https://github.com/RaffaelSchaefer/mineralDB/blob/main/app/THIRD-PARTY-NOTICES.txt#L22-L61">{}</a></footer>"#,
            lang.t(
                "Kenndaten aus Wikidata (CC0) und von den Autorinnen und Autoren der deutschsprachigen Wikipedia (bearbeitet,",
                "Reference data from Wikidata (CC0) and the authors of the German Wikipedia (adapted,",
            ),
            lang.t("Quellen und Lizenzen", "Sources and licenses")
        )?;
    }
    writeln!(out, "</body></html>")
}
