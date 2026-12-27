use anyhow::{ensure, Context, Result};
use rusqlite::{params, Connection};
use tauri::Url;

const HOST: &str = "www.mineralienatlas.de";
const INVALID: &str =
    "Bitte einen HTTPS-Link zum Lexikon oder einen Kurzlink von mineralienatlas.de einfügen.";

/// Auch Links aus einer fremden Sicherung vor dem Öffnen prüfen. Der Webview
/// erhält weder Zugriff auf den allgemeinen Opener noch auf lokale Dateipfade.
pub fn checked(value: &str) -> Result<String> {
    let value = value.trim();
    ensure!(
        value.len() <= 4096 && !value.contains('\\') && !value.chars().any(char::is_control),
        INVALID
    );
    let mut url = Url::parse(value).ok().context(INVALID)?;
    ensure!(
        url.scheme() == "https"
            && matches!(url.host_str(), Some(HOST | "mineralienatlas.de"))
            && url.port().is_none()
            && url.username().is_empty()
            && url.password().is_none(),
        INVALID
    );
    let article = url
        .path()
        .strip_prefix("/lexikon/index.php/")
        .is_some_and(|path| !path.trim_matches('/').is_empty());
    let short = url.path() == "/"
        && url
            .query()
            .and_then(|query| query.strip_prefix("l="))
            .is_some_and(|id| !id.is_empty() && id.bytes().all(|c| c.is_ascii_digit()));
    ensure!(article || short, INVALID);
    url.set_host(Some(HOST))?;
    Ok(url.into())
}

pub fn set(db: &Connection, id: i64, url: Option<&str>) -> Result<Option<String>> {
    let url = url.map(checked).transpose()?;
    ensure!(
        db.execute("UPDATE place SET atlas_url=? WHERE id=?", params![url, id])? == 1,
        "Fundort nicht gefunden."
    );
    Ok(url)
}

pub fn open(value: &str) -> Result<()> {
    // Beim Anlegen eines Links kann man die Startseite ohne Ortsdaten öffnen.
    // Als Fundort-Link selbst ist sie nicht zulässig.
    let url = match value {
        "https://www.mineralienatlas.de/" => value.to_owned(),
        _ => checked(value)?,
    };
    tauri_plugin_opener::open_url(url, None::<&str>)
        .context("Der Mineralienatlas konnte nicht im Standardbrowser geöffnet werden.")
}

#[test]
fn mineral_names_and_unicode_paths_remain_encoded() {
    for link in [
        "https://www.mineralienatlas.de/lexikon/index.php/MineralData?mineral=H%C3%A4matit",
        "https://www.mineralienatlas.de/lexikon/index.php/MineralData?mineral=Monazit-(Ce)",
        "https://www.mineralienatlas.de/lexikon/index.php/Deutschland/Th%C3%BCringen/Ort%201#Lage",
    ] {
        assert_eq!(checked(link).unwrap(), link);
    }
}
