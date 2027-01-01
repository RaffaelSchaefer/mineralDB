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
    --paper: #0b1920;
    --ink: #e0eeef;
    --accent: #88d9cc;
    --muted: #abc0c3;
    --line: #32474c;
  }}
</style>
</head>
<body>
<header>
<svg viewBox="0 0 80 80" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round" aria-hidden="true">
  <path d="M25 35V19L44 3 57 23 54 42 70 30 74 52 59 68 37 77 13 65 5 41 9 23Z"/>
  <path d="M25 19L37 26 57 23M37 26L44 3M37 26V77L25 35 17 45 9 23M5 41L17 45 37 77 54 42 60 51 70 30M74 52L60 51 37 77"/>
  <path fill="currentColor" opacity=".14" stroke="none" d="M37 26L57 23 54 42 37 77ZM17 45L5 41 13 65 37 77ZM60 51L74 52 59 68 37 77Z"/>
</svg>
<h1>{title}</h1><span>{count} {unit}</span>"#,
        lang.t("de", "en"),
        include_str!("gallery.css"),
    )?;
    if !description.is_empty() {
        write!(out, "<p>{}</p>", escape(description))?;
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
        let open = if photos == 1 {
            lang.t("Ganzes Foto", "Full photo").to_owned()
        } else {
            format!("{} {}", photos, lang.t("Fotos", "photos"))
        };
        // Nur vom Export erzeugte URLs. Auch beim Vergrößern bleibt jedes JPEG
        // genau einmal im Dokument, selbst bei eingebetteten Fotos.
        write!(out, "<details><summary><img src=\"")?;
        source(out, 0)?;
        write!(
            out,
            r#"" alt="{title}" loading="lazy">
<span><span class="expand">{open}</span><span class="collapse">{}</span>
<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true">
<path d="M2 9v5h5m2-12h5v5M2 14L14 2"/></svg></span></summary>"#,
            lang.t("Einklappen", "Collapse"),
        )?;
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
        write!(out, "</details>")?;
    }
    write!(out, "<h2>{title}")?;
    if !card.title.is_empty() && !card.subtitle.is_empty() {
        write!(out, " <small>{}</small>", escape(&card.subtitle))?;
    }
    write!(out, "</h2>")?;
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
    writeln!(out, "</article>")?;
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
