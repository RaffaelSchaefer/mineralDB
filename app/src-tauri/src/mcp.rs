//! Lokaler MCP-Server. Ein KI-Assistent startet die App mit `--mcp` und fragt die Sammlung über
//! stdin und stdout ab, auch neben dem geöffneten Fenster. Alle Werkzeuge lesen nur.
//! Texte für den Assistenten sind englisch, er antwortet in der Sprache des Gesprächs.
use crate::{catalog, files, DATABASE};
use anyhow::{anyhow, ensure, Context};
use base64::{prelude::BASE64_STANDARD, Engine};
use rmcp::{
    handler::server::wrapper::Parameters,
    model::{ContentBlock, IntoContents},
    schemars, tool, tool_handler, tool_router, ServerHandler, ServiceExt,
};
use rusqlite::Connection;
use serde::Deserialize;
use serde_json::{json, Map, Value};
use std::path::PathBuf;

/// Freigaben aus den Einstellungen, als Dateien neben der Datenbank. Dieser Prozess kann die
/// Einstellungen der Oberfläche nicht lesen.
pub(crate) const ENABLED: &str = "KI-Zugriff.erlaubt";
pub(crate) const ACQUISITION: &str = "KI-Erwerb.erlaubt";

/// Programmpfad für die Einrichtung im Assistenten. Ein AppImage hängt das Programm nur
/// vorübergehend ein, dort zählt der Pfad des Pakets.
pub(crate) fn command() -> String {
    std::env::var_os("APPIMAGE")
        .map(PathBuf::from)
        .or_else(|| std::env::current_exe().ok())
        .unwrap_or_default()
        .to_string_lossy()
        .into_owned()
}

/// Läuft, bis der Assistent stdin schließt.
pub fn serve(folder: PathBuf) -> anyhow::Result<()> {
    // Ein Thread genügt und dekodiert nie zwei große Fotos zugleich.
    tokio::runtime::Builder::new_current_thread()
        .enable_all()
        .build()?
        .block_on(async {
            let service = Server { folder }.serve(rmcp::transport::stdio()).await?;
            service.waiting().await?;
            Ok(())
        })
}

struct Server {
    folder: PathBuf,
}

/// Fehler gehen als Text an den Assistenten, damit er sie erklären kann.
struct Failure(anyhow::Error);

impl<E: Into<anyhow::Error>> From<E> for Failure {
    fn from(error: E) -> Self {
        Self(error.into())
    }
}

impl IntoContents for Failure {
    fn into_contents(self) -> Vec<ContentBlock> {
        vec![ContentBlock::text(format!("{:#}", self.0))]
    }
}

/// Treffer oder Namen pro Aufruf, wenn der Assistent nichts angibt.
fn page() -> usize {
    25
}

// Auswahllisten stehen direkt im Feld, nicht jedes Programm löst `$ref` auf.
#[derive(Deserialize, Default, Clone, Copy, PartialEq, schemars::JsonSchema)]
#[serde(rename_all = "snake_case")]
#[schemars(inline)]
enum Sort {
    #[default]
    Relevance,
    Code,
    Mineral,
    Locality,
    Country,
    Value,
}

#[derive(Deserialize, Default, schemars::JsonSchema)]
#[serde(default, deny_unknown_fields)]
struct Search {
    /// Words that must all occur in the number, mineral, companions, locality or form. Parts of words match too.
    query: String,
    /// Exact mineral name as spelled in the collection, for example "Fluorit".
    mineral: String,
    /// Exact German country name, for example "Deutschland".
    country: String,
    /// Part of the locality name, for example "Grube Clara".
    locality: String,
    /// Part of the companions, for example "Quarz".
    companions: String,
    /// Part of the form, for example "Kristall".
    form: String,
    /// Only specimens with a photo.
    with_photo: bool,
    /// `relevance` (default) puts the best match for `query` first, `code` is the natural order of specimen numbers. `value` compares in euros and needs access to acquisition and value.
    sort: Sort,
    descending: bool,
    /// Specimens per call, 100 at most.
    #[serde(default = "page")]
    limit: usize,
    /// Specimens to skip, for the next page.
    offset: usize,
}

#[derive(Deserialize, Clone, Copy, schemars::JsonSchema)]
#[serde(rename_all = "snake_case")]
#[schemars(inline)]
enum Field {
    Mineral,
    Country,
    Locality,
}

#[derive(Deserialize, schemars::JsonSchema)]
#[serde(deny_unknown_fields)]
struct Values {
    field: Field,
    /// Only names that contain this text, ignoring case.
    #[serde(default)]
    contains: String,
    /// Names per call, 200 at most.
    #[serde(default = "page")]
    limit: usize,
}

#[derive(Deserialize, schemars::JsonSchema)]
#[serde(deny_unknown_fields)]
struct SpecimenId {
    /// `id` from search_specimens, not the specimen number.
    id: i64,
}

#[derive(Deserialize, schemars::JsonSchema)]
#[serde(deny_unknown_fields)]
struct PhotoId {
    /// `photo_id` from search_specimens or get_specimen.
    photo_id: i64,
}

/// Namen mit der Zahl ihrer Stufen, die häufigsten zuerst.
fn tally(db: &Connection, field: Field, contains: &str) -> rusqlite::Result<Vec<Value>> {
    let column = match field {
        Field::Mineral => "s.mineral",
        Field::Country => "p.country",
        Field::Locality => "p.name",
    };
    db.prepare(&format!(
        "SELECT {column},count(*) n FROM active_specimen s
         LEFT JOIN resolved_place p ON p.id=s.place_id
         WHERE {column}<>'' AND instr(lower_unicode({column}),?)>0
         GROUP BY {column} ORDER BY n DESC,{column}"
    ))?
    .query_map([contains.trim().to_lowercase()], |r| {
        Ok(json!({"name": r.get::<_, String>(0)?, "specimens": r.get::<_, i64>(1)?}))
    })?
    .collect()
}

/// Angaben einer Stufe. Leere Felder entfallen, Erwerb und Wert gibt es nur mit Freigabe.
fn specimen(row: &Value, acquisition: bool) -> Map<String, Value> {
    let mut names = vec![
        ("id", "id"),
        ("code", "code"),
        ("mineral", "mineral"),
        ("companions", "companions"),
        ("place", "locality"),
        ("country", "country"),
        ("form", "form"),
        ("photo", "photo_id"),
    ];
    if acquisition {
        names.extend([
            ("kind", "acquisition"),
            ("source", "source"),
            ("year", "year"),
            ("price", "price"),
        ]);
    }
    let mut out: Map<_, _> = names
        .into_iter()
        .filter(|(key, _)| !row[key].is_null() && row[key] != "")
        .map(|(key, name)| (name.to_owned(), row[key].clone()))
        .collect();
    if let Some(cents) = row["cents"].as_i64().filter(|_| acquisition) {
        out.insert("value".into(), json!(cents as f64 / 100.0));
        out.insert("currency".into(), row["currency"].clone());
    }
    out
}

impl Server {
    /// Prüft die Freigaben bei jedem Aufruf, damit das Ausschalten sofort gilt. Die Verbindung
    /// lebt nur für diesen Aufruf und hält weder Sperren noch die Datei fest.
    fn open(&self) -> anyhow::Result<(Connection, bool)> {
        ensure!(
            self.folder.join(ENABLED).is_file(),
            "Access is turned off. Only the user can turn it on in the Crystal journey app: \
             Einstellungen > Funktionen > KI-Assistenten (in English: Settings > Features > \
             AI assistants)."
        );
        let db = catalog::open_read_only(&self.folder.join(DATABASE)).map_err(|error| {
            // SQLite nennt den vollen Pfad. Er gehört ins Protokoll des Programms, nicht zum Anbieter.
            eprintln!("{error:#}");
            anyhow!(
                "The collection could not be read. Ask the user to start Crystal journey once \
                 and then to restart this AI assistant."
            )
        })?;
        Ok((db, self.folder.join(ACQUISITION).is_file()))
    }
}

#[tool_router]
impl Server {
    /// Size of the collection and its most common minerals and countries.
    #[tool(annotations(
        title = "Collection overview",
        read_only_hint = true,
        open_world_hint = false
    ))]
    fn collection_overview(&self) -> Result<String, Failure> {
        let (db, _) = self.open()?;
        let (specimens, photos): (i64, i64) = db.query_row(
            "SELECT count(*),(SELECT count(DISTINCT specimen_id) FROM visible_photo)
             FROM active_specimen",
            [],
            |r| Ok((r.get(0)?, r.get(1)?)),
        )?;
        let minerals = tally(&db, Field::Mineral, "")?;
        let countries = tally(&db, Field::Country, "")?;
        Ok(json!({
            "specimens": specimens,
            "specimens_with_photos": photos,
            "minerals": minerals.len(),
            "countries": countries.len(),
            "localities": tally(&db, Field::Locality, "")?.len(),
            "most_common_minerals": minerals.iter().take(20).collect::<Vec<_>>(),
            "most_common_countries": countries.iter().take(20).collect::<Vec<_>>(),
        })
        .to_string())
    }

    /// Find specimens. All filters apply together. `total` counts every match, so it also answers "how many" questions.
    #[tool(annotations(
        title = "Search specimens",
        read_only_hint = true,
        open_world_hint = false
    ))]
    fn search_specimens(&self, Parameters(search): Parameters<Search>) -> Result<String, Failure> {
        let (db, acquisition) = self.open()?;
        if search.sort == Sort::Value && !acquisition {
            return Err(anyhow!(
                "The user does not share acquisition and value. Only the user can change this in \
                 Crystal journey, in the settings for AI assistants."
            )
            .into());
        }
        let contains = |field, value: &str| {
            (!value.trim().is_empty()).then(|| catalog::Rule {
                field,
                value: value.into(),
                exclude: false,
            })
        };
        let ids = catalog::find(
            &db,
            catalog::Filter {
                q: search.query,
                mineral: search.mineral.trim().into(),
                country: search.country.trim().into(),
                place_name: search.locality.trim().into(),
                rules: [
                    contains(catalog::FilterField::Companions, &search.companions),
                    contains(catalog::FilterField::Form, &search.form),
                ]
                .into_iter()
                .flatten()
                .collect(),
                photos: search.with_photo,
                sort: match search.sort {
                    Sort::Relevance => "rank",
                    Sort::Code => "code",
                    Sort::Mineral => "mineral",
                    Sort::Locality => "place",
                    Sort::Country => "country",
                    Sort::Value => "value",
                }
                .into(),
                desc: search.descending,
                hide_acquisition: !acquisition,
                ..Default::default()
            },
        )?;
        let total = ids.len();
        let page = ids
            .into_iter()
            .skip(search.offset)
            .take(search.limit.clamp(1, 100))
            .collect();
        let specimens: Vec<_> = catalog::rows(&db, page)?
            .iter()
            .map(|row| specimen(row, acquisition))
            .collect();
        Ok(json!({"total": total, "offset": search.offset, "specimens": specimens}).to_string())
    }

    /// List the minerals, countries or localities of the collection with their number of specimens, most common first. Use it to find the exact spelling for search_specimens.
    #[tool(annotations(title = "List names", read_only_hint = true, open_world_hint = false))]
    fn list_values(&self, Parameters(values): Parameters<Values>) -> Result<String, Failure> {
        let (db, _) = self.open()?;
        let mut names = tally(&db, values.field, &values.contains)?;
        let total = names.len();
        names.truncate(values.limit.clamp(1, 200));
        Ok(json!({"total": total, "values": names}).to_string())
    }

    /// Everything the user shares about one specimen, including saved coordinates and photos.
    #[tool(annotations(title = "Get specimen", read_only_hint = true, open_world_hint = false))]
    fn get_specimen(
        &self,
        Parameters(SpecimenId { id }): Parameters<SpecimenId>,
    ) -> Result<String, Failure> {
        let (db, acquisition) = self.open()?;
        let detail = catalog::detail(&db, id)
            .with_context(|| format!("There is no specimen with id {id}"))?;
        // `original` bleibt weg: Die Importzeile enthält Preise und absolute Fotopfade.
        let mut row = detail["fields"].clone();
        row["id"] = json!(id);
        row["country"] = detail["country"].clone();
        let mut out = specimen(&row, acquisition);
        if let Some(place) = detail["placeId"].as_i64() {
            let (lat, lon, atlas): (Option<f64>, Option<f64>, Option<String>) = db.query_row(
                "SELECT lat,lon,atlas_url FROM place WHERE id=?",
                [place],
                |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?)),
            )?;
            if let (Some(lat), Some(lon)) = (lat, lon) {
                out.insert("coordinates".into(), json!({"lat": lat, "lon": lon}));
            }
            if let Some(url) = atlas {
                out.insert("mineralienatlas_url".into(), json!(url));
            }
        }
        let photos: Vec<_> = detail["photos"]
            .as_array()
            .into_iter()
            .flatten()
            .map(|photo| {
                // Nur der Dateiname. Der Pfad verriete Benutzer- und Ordnernamen.
                let name = photo["path"]
                    .as_str()
                    .and_then(|p| p.rsplit(['/', '\\']).next());
                json!({"photo_id": photo["id"], "file_name": name, "favorite": photo["favorite"]})
            })
            .collect();
        if !photos.is_empty() {
            out.insert("photos".into(), json!(photos));
        }
        Ok(Value::from(out).to_string())
    }

    /// Show a photo of a specimen as a small preview, 480 pixels at most.
    #[tool(annotations(title = "Get photo", read_only_hint = true, open_world_hint = false))]
    fn get_photo(
        &self,
        Parameters(PhotoId { photo_id }): Parameters<PhotoId>,
    ) -> Result<ContentBlock, Failure> {
        let (db, _) = self.open()?;
        let path = catalog::photo_path(&db, photo_id)
            .with_context(|| format!("There is no photo with id {photo_id}"))?;
        let jpeg = files::image(&path, true)?;
        Ok(ContentBlock::image(
            BASE64_STANDARD.encode(jpeg),
            "image/jpeg",
        ))
    }
}

#[tool_handler(
    name = "crystal-journey",
    instructions = "Read-only access to the user's own mineral collection in the desktop app \
Crystal journey. A specimen (German: Stufe) has a number (code), a mineral, companions (associated \
minerals, German: Paragenese), a locality with country and a form (habit, size and notes, German: \
Ausprägung). Names are stored as the user typed them, mostly in German: search for Fluorit, not \
fluorite, and for Deutschland, not Germany. If a search finds nothing, look up the spelling with \
list_values. Localities are free text with many variants, so search for their most distinctive part."
)]
impl ServerHandler for Server {}
