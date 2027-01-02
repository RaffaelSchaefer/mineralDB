//! Der Assistent wählt Stufen und öffentliche Felder, keine Dateipfade oder
//! fertig befüllten Karten. Aufbereitung, Fotokopien und HTML wie im Fenster.
use super::{photos, rows, Card, Export, Options, Style};
use crate::{mcp_render, Language};
use anyhow::{anyhow, ensure, Context, Result};
use rmcp::schemars::{self, JsonSchema};
use rusqlite::Connection;
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use std::{
    collections::HashSet,
    path::{Path, PathBuf},
};

#[derive(Deserialize, Serialize, Hash, Eq, PartialEq, JsonSchema)]
#[serde(rename_all = "camelCase")]
#[schemars(inline)]
enum Field {
    Code,
    Mineral,
    Place,
    Country,
    Companions,
    Form,
    Formula,
    System,
    Mohs,
    Density,
    Lapis,
    Strunz,
    Dana,
    Symbol,
    ImaNumber,
    ImaStatus,
    Point,
    SpaceGroup,
    Cell,
    Z,
    Color,
    Streak,
    Lustre,
    Transparency,
    Mass,
    Atoms,
    Composition,
}

fn public_fields() -> Vec<Field> {
    use Field::*;
    vec![
        Code, Mineral, Place, Country, Companions, Form, Formula, System,
    ]
}

#[derive(Default, Deserialize, Serialize, JsonSchema)]
#[serde(rename_all = "lowercase")]
#[schemars(inline)]
enum Design {
    #[default]
    Fluent,
    Plain,
    Custom,
}

#[derive(Deserialize, JsonSchema)]
#[serde(deny_unknown_fields)]
#[schemars(transform = crate::mcp::without_null)]
pub(crate) struct Input {
    /// 1–100 distinct specimen ids from search_specimens in display order.
    #[schemars(length(min = 1, max = 100))]
    specimen_ids: Vec<i64>,
    /// Public page title. Omit for the localized default.
    #[serde(default)]
    title: String,
    /// Optional public introduction. Use plain text.
    #[serde(default)]
    description: String,
    /// Labels and stock mineral facts in German (default) or English.
    #[serde(default)]
    language: Language,
    /// Public fields only. Defaults to number, mineral, locality, country, companions, form, formula and crystal system.
    #[serde(default = "public_fields")]
    fields: Vec<Field>,
    /// Fluent gallery (default), plain HTML tables without CSS, or a custom stylesheet.
    #[serde(default)]
    style: Design,
    /// Required for custom only. Offline CSS without imports, URLs or style tags. Comments are public too.
    css: Option<String>,
    /// First visible photo per specimen (default), visible favorites, all visible photos or none.
    #[serde(default)]
    photos: photos::Mode,
    /// Maximum photo edge in pixels, default 1600.
    #[schemars(range(min = 320, max = 3840))]
    resolution: Option<u32>,
    /// JPEG quality, default 85.
    #[schemars(range(min = 40, max = 100))]
    quality: Option<u8>,
    /// True (default) for one file. False links JPEG copies in an adjacent folder.
    embedded: Option<bool>,
}

fn available(path: &Path) -> bool {
    path.is_absolute() && path.is_dir() && path.canonicalize().is_ok_and(|p| p == path)
}

impl Input {
    fn prepare(self, db: &Connection) -> Result<Export> {
        let ids = &self.specimen_ids;
        ensure!(
            (1..=100).contains(&ids.len())
                && ids.iter().all(|i| *i > 0)
                && ids.iter().collect::<HashSet<_>>().len() == ids.len(),
            "Choose 1–100 distinct positive specimen ids from search_specimens."
        );
        ensure!(
            !self.fields.is_empty()
                && self.fields.iter().collect::<HashSet<_>>().len() == self.fields.len(),
            "Choose at least one public field and include each field only once."
        );
        let resolution = self.resolution.unwrap_or(1600);
        let quality = self.quality.unwrap_or(85);
        ensure!(
            (320..=3840).contains(&resolution) && (40..=100).contains(&quality),
            "Use a resolution of 320–3840 pixels and JPEG quality of 40–100."
        );
        let style = match (self.style, self.css) {
            (Design::Fluent, None) => Style::Fluent,
            (Design::Plain, None) => Style::Plain,
            (Design::Custom, Some(css)) => Style::Custom(css),
            _ => anyhow::bail!("Supply css exactly when style is custom."),
        };
        use Field::*;
        let facts = self
            .fields
            .iter()
            .any(|f| !matches!(f, Code | Mineral | Place | Country | Companions | Form));
        let options = Options {
            title: self.title,
            description: self.description,
            style,
            facts,
            mode: self.photos,
            resolution,
            quality,
            count: ids.len(),
        };
        let mut job = Export::new(options, self.language)?;
        // Dieselbe Momentaufnahme für die Texte und die sichtbaren Fotos.
        // Keine privaten Zusatzfelder anfordern, auch bei weitergehender MCP-Freigabe.
        let tx = db.unchecked_transaction()?;
        let data = rows(&tx, ids, &[], Language::En)?;
        let paths = ids
            .iter()
            .map(|&id| photos::select(&tx, id, self.photos))
            .collect::<Result<Vec<_>>>()?;
        // Die Bildverarbeitung soll Änderungen in der App nicht blockieren.
        tx.commit()?;
        let cards: Vec<Card> = serde_json::from_value(mcp_render::html_cards(json!({
            "language":self.language, "fields":self.fields, "rows":data
        }))?)?;
        ensure!(
            cards.iter().map(|c| c.id).eq(ids.iter().copied()),
            "Unexpected gallery order."
        );
        job.append_selected(cards, paths)?;
        Ok(job)
    }

    pub(crate) fn run(
        self,
        db: &Connection,
        folder: Option<PathBuf>,
        save: bool,
    ) -> Result<String> {
        const DENIED: &str = "Ask the user to allow an HTML export folder in Crystal journey under Settings > Experiments > AI assistants.";
        let folder = folder.filter(|root| available(root));
        ensure!(!save || folder.is_some(), DENIED);
        let embedded = self.embedded.unwrap_or(true);
        let job = self.prepare(db).map_err(|error| {
            if error.is::<std::io::Error>() || error.is::<rusqlite::Error>() {
                anyhow!("Could not prepare the gallery. Check the collection and available space.")
            } else {
                error
            }
        })?;
        let sizes = job.summary()?;
        let sample: Vec<_> = job.entries.iter().take(3).map(|(card, _)| card).collect();
        let mut result = json!({
            "specimens": job.entries.len(), "photos": job.photos, "missing": job.missing,
            "without": sizes["without"], "redacted": job.redacted, "sample":sample,
            "embedded_bytes":sizes["embedded"], "linked_bytes":sizes["linked"],
            "bytes":sizes[if embedded {"embedded"} else {"linked"}],
            "can_export":folder.is_some(),
        });
        if save {
            // Der Ordner kann während der Bildaufbereitung verschoben worden sein.
            let root = folder.filter(|root| available(root)).context(DENIED)?;
            let relative = save_page(&job, &root, embedded).map_err(|_| {
                anyhow!(
                    "Could not save the gallery. Check the authorized folder and available space."
                )
            })?;
            result["relative_path"] = Value::String(relative);
        }
        Ok(result.to_string())
    }
}

// Nur nach erfolgreichem Speichern behalten. Der absolute Pfad aus Export::save
// bleibt auf dem Gerät. Der Name hängt weder vom Titel noch von Stufendaten ab.
fn save_page(job: &Export, root: &Path, embedded: bool) -> Result<String> {
    let dir = tempfile::Builder::new()
        .prefix("Galerie-")
        .rand_bytes(10)
        .tempdir_in(root)?;
    job.save(&dir.path().join("index.html"), embedded)?;
    let name = dir.path().file_name().unwrap().to_string_lossy();
    let relative = format!("{name}/index.html");
    let _ = dir.keep();
    Ok(relative)
}

#[cfg(test)]
mod tests {
    use crate::{mcp, Request, Store};
    use anyhow::Result;
    use serde_json::json;
    use tempfile::tempdir;

    #[test]
    fn only_a_chosen_directory_can_replace_an_existing_grant() -> Result<()> {
        let home = tempdir()?;
        let root = home.path();
        let mut store = Store::new(root.to_owned())?;
        let first = tempdir()?;
        let second = tempdir()?;
        assert!(mcp::set_html_folder(root, Some(first.path())).is_err());
        std::fs::write(
            root.join(mcp::HTML_FOLDER),
            serde_json::to_vec(&first.path())?,
        )?;
        store.execute(Request::AllowMcp {
            access: Some(mcp::Access::Suggest),
            acquisition: None,
            custom_fields: None,
        })?;
        assert!(mcp::html_folder(root).is_none());
        mcp::set_html_folder(root, Some(first.path()))?;
        assert!(mcp::set_html_folder(root, Some(&root.join(mcp::ENABLED))).is_err());
        assert_eq!(mcp::html_folder(root), Some(first.path().canonicalize()?));
        mcp::set_html_folder(root, Some(second.path()))?;
        store.execute(Request::AllowMcp {
            access: None,
            acquisition: Some(true),
            custom_fields: None,
        })?;
        assert_eq!(
            store.execute(Request::Meta)?["mcp"]["htmlExportFolder"],
            json!(second.path().canonicalize()?)
        );
        store.execute(Request::McpHtmlFolder { clear: true })?;
        assert!(mcp::html_folder(root).is_none());
        Ok(())
    }
}
