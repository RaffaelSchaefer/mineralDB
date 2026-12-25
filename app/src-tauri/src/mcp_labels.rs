//! Designs und eigenständige Druckaufträge im KI-Eingang. Keine eigenen Druckregeln
//! im Server: Sowohl die Vorschau als auch die Bogenplanung verwenden den Editor.
use crate::{label_data, label_png, mcp::without_null, proposals, Language};
use anyhow::{anyhow, bail, ensure, Context, Result};
use rmcp::schemars::{self, JsonSchema};
use rquickjs::{CatchResultExt, Function, Object, Runtime};
use rusqlite::Connection;
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use std::{
    collections::HashSet,
    path::Path,
    time::{Duration, Instant},
};

// Nur das bei der Übersetzung gebündelte Programm ausführen. Felder, Texte und
// Stufendaten sind Argumente. Der Kontext hat weder Dateizugriff noch Netzwerk.
fn editor(action: &str, input: Value) -> Result<Value> {
    let runtime = Runtime::new()?;
    runtime.set_memory_limit(64 * 1024 * 1024);
    let deadline = Instant::now() + Duration::from_secs(5);
    runtime.set_interrupt_handler(Some(Box::new(move || Instant::now() >= deadline)));
    let context = rquickjs::Context::full(&runtime)?;
    let result = context
        .with(|ctx| -> Result<String> {
            // Für die Prüfung der UTF-8-Länge von QR-Codes.
            ctx.globals().set(
                "utf8",
                Function::new(ctx.clone(), |text: String| text.into_bytes())?,
            )?;
            ctx.eval::<(), _>("globalThis.TextEncoder = class { encode(s) { return utf8(s) } }")?;
            ctx.eval::<(), _>(include_str!(concat!(env!("OUT_DIR"), "/labels.js")))
                .catch(&ctx)
                .map_err(|e| anyhow!("{e}"))?;
            let labels: Object = ctx.globals().get("labels")?;
            let function: Function = labels.get(action)?;
            let measure = Function::new(ctx.clone(), label_png::measure)?;
            function
                .call((input.to_string(), measure))
                .catch(&ctx)
                .map_err(|e| anyhow!("{e}"))
        })
        .map_err(|error| {
            eprintln!("Label {action}: {error:#}");
            anyhow!("Could not process the label design.")
        })?;
    Ok(serde_json::from_str(&result)?)
}

#[derive(Clone, Copy, Serialize, Deserialize, JsonSchema)]
#[serde(deny_unknown_fields)]
#[schemars(inline)]
pub(crate) struct Size {
    width: f64,
    height: f64,
}

impl Default for Size {
    fn default() -> Self {
        Self {
            width: 40.,
            height: 30.,
        }
    }
}

impl Size {
    fn check(&self) -> Result<()> {
        ensure!(
            [self.width, self.height]
                .iter()
                .all(|n| *n > 0. && *n <= 5080.),
            "Box dimensions must be positive and at most 5080 mm."
        );
        Ok(())
    }
}

#[derive(Serialize, Deserialize, JsonSchema)]
#[serde(deny_unknown_fields)]
#[schemars(inline)]
struct Position {
    x: f64,
    y: f64,
    w: f64,
    h: f64,
}

#[derive(Serialize, Deserialize, JsonSchema, PartialEq, Eq, Hash)]
#[serde(rename_all = "snake_case")]
#[schemars(inline)]
enum Field {
    Mineral,
    Code,
    Place,
    Country,
    Formula,
    System,
    Strunz,
    Lapis,
    Companions,
    Form,
    Year,
    Provenance,
    Caption,
    Logo,
    Qr,
    Rule,
    Text,
}

#[derive(Serialize, Deserialize, JsonSchema)]
#[serde(deny_unknown_fields)]
#[schemars(inline, transform = without_null)]
struct Item {
    /// place = locality, provenance = previous owner, qr = specimen number, logo = built-in crystal.
    field: Field,
    /// Optional position and size in percent of the label from the top left. Omit for automatic layout.
    #[serde(skip_serializing_if = "Option::is_none")]
    r#box: Option<Position>,
    /// Required for custom text only. May include {Number}, {Mineral} or {Locality}.
    #[serde(skip_serializing_if = "Option::is_none")]
    text: Option<String>,
    /// Sans, Condensed, Serif, Mono or Tinos.
    #[serde(skip_serializing_if = "Option::is_none")]
    font: Option<String>,
    /// Nominal size in points. The editor fits text to the available space.
    #[serde(skip_serializing_if = "Option::is_none")]
    size: Option<f64>,
    #[serde(skip_serializing_if = "Option::is_none")]
    bold: Option<bool>,
    /// left, center or right.
    #[serde(skip_serializing_if = "Option::is_none")]
    align: Option<String>,
    /// Field colour, #RRGGBB.
    #[serde(skip_serializing_if = "Option::is_none")]
    color: Option<String>,
    /// Include associated minerals in the mineral title.
    #[serde(skip_serializing_if = "Option::is_none")]
    with_companions: Option<bool>,
}

#[derive(Default, Serialize, Deserialize, JsonSchema)]
#[schemars(inline)]
enum Preset {
    #[default]
    Sammlungsdose,
    Kabinett,
    Systematik,
    Inventar,
    #[serde(rename = "Leere Fläche")]
    Blank,
}

#[derive(Default, Serialize, Deserialize, JsonSchema)]
#[serde(deny_unknown_fields)]
#[schemars(inline, transform = without_null)]
struct Design {
    /// Name of the new design, up to 70 characters.
    name: String,
    #[serde(default)]
    preset: Preset,
    /// Label dimensions in millimetres. Defaults to the preview specimen's box or 40 by 30.
    #[serde(skip_serializing_if = "Option::is_none")]
    box_size_mm: Option<Size>,
    /// Optional specimen for the preview. It is not part of the saved design.
    #[serde(skip_serializing_if = "Option::is_none")]
    specimen_id: Option<i64>,
    /// none, single or double.
    #[serde(skip_serializing_if = "Option::is_none")]
    frame: Option<String>,
    /// Frame and field colour, #RRGGBB.
    #[serde(skip_serializing_if = "Option::is_none")]
    ink: Option<String>,
    /// Background colour, #RRGGBB.
    #[serde(skip_serializing_if = "Option::is_none")]
    paper: Option<String>,
    /// Collection name, used by the caption field.
    #[serde(skip_serializing_if = "Option::is_none")]
    caption: Option<String>,
}

#[derive(Deserialize, JsonSchema)]
#[serde(deny_unknown_fields)]
#[schemars(transform = without_null)]
pub(crate) struct Prepare {
    #[serde(flatten)]
    design: Design,
    /// All visible fields, up to 32. Omit to use the preset. Only text may occur more than once.
    items: Option<Vec<Item>>,
}

#[derive(Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub(crate) struct Layout {
    design: Design,
    items: Vec<Item>,
}

fn color(value: &str) -> bool {
    value.len() == 7 && value.starts_with('#') && value[1..].bytes().all(|b| b.is_ascii_hexdigit())
}

fn text(value: &str, max: usize) -> bool {
    !value.trim().is_empty()
        && value.encode_utf16().count() <= max
        && !value.chars().any(char::is_control)
}

impl Layout {
    pub fn check(&self) -> Result<()> {
        let d = &self.design;
        ensure!(
            text(&d.name, 70),
            "Use a design name of 1 to 70 characters."
        );
        d.box_size_mm.context("Missing box size.")?.check()?;
        ensure!(
            matches!(
                d.frame.as_deref(),
                None | Some("none" | "single" | "double")
            ),
            "Invalid frame."
        );
        ensure!(
            d.ink.as_deref().is_none_or(color) && d.paper.as_deref().is_none_or(color),
            "Use #RRGGBB colours."
        );
        ensure!(
            d.caption.as_deref().is_none_or(|s| text(s, 500)),
            "Invalid caption."
        );
        ensure!(
            (1..=32).contains(&self.items.len()),
            "Select 1 to 32 visible fields."
        );
        let mut seen = HashSet::new();
        for item in &self.items {
            ensure!(
                item.field == Field::Text || seen.insert(&item.field),
                "Only custom text may be repeated."
            );
            ensure!(
                match (&item.field, &item.text) {
                    (Field::Text, Some(s)) => text(s, 500),
                    (Field::Text, _) | (_, Some(_)) => false,
                    _ => true,
                },
                "Use text only with a text field, 1 to 500 characters."
            );
            ensure!(
                item.with_companions.is_none() || item.field == Field::Mineral,
                "Only mineral supports with_companions."
            );
            ensure!(
                item.font
                    .as_deref()
                    .is_none_or(|s| matches!(s, "Sans" | "Condensed" | "Serif" | "Mono" | "Tinos"))
                    && item
                        .align
                        .as_deref()
                        .is_none_or(|s| matches!(s, "left" | "center" | "right"))
                    && item.color.as_deref().is_none_or(color)
                    && item.size.is_none_or(|n| n > 0. && n <= 500.),
                "Invalid font, alignment, colour or text size."
            );
            if let Some(b) = &item.r#box {
                ensure!(
                    b.x >= 0.
                        && b.y >= 0.
                        && b.w > 0.
                        && b.h > 0.
                        && b.x + b.w <= 100.
                        && b.y + b.h <= 100.,
                    "Keep each box inside the label (0 to 100 percent)."
                );
            }
        }
        ensure!(
            self.items.iter().any(|i| i.field != Field::Rule),
            "A divider alone is not a label."
        );
        Ok(())
    }
}

fn specimen(db: &Connection, id: i64) -> Result<QueueRow> {
    db.query_row(
        "SELECT s.code,s.mineral,l.width,l.height FROM active_specimen s
         LEFT JOIN specimen_label l ON l.specimen_id=s.id WHERE s.id=?",
        [id],
        |r| {
            Ok(QueueRow {
                id,
                code: r.get(0)?,
                mineral: r.get(1)?,
                size: match r.get::<_, Option<f64>>(2)? {
                    Some(width) => Some(Size {
                        width,
                        height: r.get(3)?,
                    }),
                    None => None,
                },
            })
        },
    )
    .with_context(|| format!("There is no specimen with id {id}"))
}

impl Prepare {
    pub fn layout(self, db: &Connection) -> Result<Layout> {
        let mut design = self.design;
        design.name = design.name.trim().into();
        let size = design
            .specimen_id
            .map(|id| specimen(db, id))
            .transpose()?
            .and_then(|row| row.size);
        design.box_size_mm = Some(design.box_size_mm.or(size).unwrap_or_default());
        let items = match self.items {
            Some(items) => items,
            None => serde_json::from_value(editor("defaults", json!(design.preset))?)?,
        };
        let layout = Layout { design, items };
        layout.check()?;
        Ok(layout)
    }
}

fn resolve(db: &Connection, folder: &Path, id: &str) -> Result<Layout> {
    if let Ok(preset) = serde_json::from_value::<Preset>(json!(id)) {
        let design = Design {
            name: id.to_string(),
            preset,
            ..Default::default()
        };
        return Prepare {
            design,
            items: None,
        }
        .layout(db);
    }
    proposals::design(folder, id)
}

fn default_design() -> String {
    "Sammlungsdose".into()
}

#[derive(Deserialize, JsonSchema)]
#[serde(deny_unknown_fields)]
#[schemars(transform = without_null)]
pub(crate) struct Show {
    /// Design ID from prepare_design, or Sammlungsdose, Kabinett, Systematik or Inventar.
    #[serde(default = "default_design")]
    design_id: String,
    /// Use a specimen from the collection instead of the design's preview or sample.
    specimen_id: Option<i64>,
    /// Override the preview size in millimetres.
    box_size_mm: Option<Size>,
}

impl Show {
    pub fn png(self, db: &Connection, folder: &Path, acquisition: bool) -> Result<Vec<u8>> {
        let mut layout = resolve(db, folder, &self.design_id)?;
        let mut row = Value::Null;
        let mut size = self.box_size_mm;
        if let Some(id) = self.specimen_id.or(layout.design.specimen_id) {
            if size.is_none() && self.specimen_id.is_some() {
                size = specimen(db, id)?.size;
            }
            row = label_data::rows(db, &[id])?
                .get_mut(0)
                .context("Specimen unavailable.")?
                .take();
            // Vor der Platzhalterauflösung filtern, auch bei Freitext.
            if !acquisition {
                row["year"] = json!("");
                row["provenance"] = json!("");
            }
        }
        let size = size.or(layout.design.box_size_mm).unwrap_or_default();
        size.check()?;
        layout.design.box_size_mm = Some(size);
        let drawing = editor("preview", json!({"layout":layout,"row":row}))?;
        ensure!(
            drawing["empty"] != true,
            "The label is empty for this specimen."
        );
        label_png::render(
            size.width,
            size.height,
            drawing["paper"].as_str().context("Missing paper colour.")?,
            &drawing["marks"],
        )
    }
}

#[derive(Deserialize, JsonSchema, Serialize)]
#[serde(default, deny_unknown_fields)]
#[schemars(transform = without_null)]
pub(crate) struct Print {
    /// Design ID from prepare_design, or Sammlungsdose, Kabinett, Systematik or Inventar.
    design_id: String,
    /// 1 to 100 distinct specimen IDs in print order. Omit to use the current label list (up to 100).
    specimen_ids: Option<Vec<i64>>,
    /// Fallback size for specimens without an assigned box.
    box_size_mm: Option<Size>,
    /// Copies per specimen, 1 to 100.
    copies: usize,
    /// A3, A4, A5 or A6.
    format: String,
    /// cut for straight cuts, paper to save paper.
    mode: String,
    /// Margin on all four sides.
    margin_mm: f64,
    /// Gap between labels.
    gap_mm: f64,
    /// Include cut marks.
    marks: bool,
}

impl Default for Print {
    fn default() -> Self {
        Self {
            design_id: default_design(),
            specimen_ids: None,
            box_size_mm: None,
            copies: 1,
            format: "A4".into(),
            mode: "cut".into(),
            margin_mm: 10.,
            gap_mm: 3.,
            marks: true,
        }
    }
}

#[derive(Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
struct QueueRow {
    id: i64,
    code: String,
    mineral: String,
    size: Option<Size>,
}

#[derive(Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub(crate) struct Job {
    layout: Layout,
    rows: Vec<QueueRow>,
    sheet: Value,
    mode: String,
    marks: bool,
}

impl Job {
    pub fn check(&self) -> Result<()> {
        self.layout.check()?;
        ensure!(
            (1..=100).contains(&self.rows.len()),
            "Select 1 to 100 specimens."
        );
        let mut seen = HashSet::new();
        for row in &self.rows {
            ensure!(seen.insert(row.id), "Use each specimen only once.");
            if let Some(size) = row.size {
                size.check()?;
            }
        }
        ensure!(
            matches!(self.mode.as_str(), "cut" | "paper")
                && matches!(
                    self.sheet["format"].as_str(),
                    Some("A3" | "A4" | "A5" | "A6")
                )
                && matches!(self.sheet["copies"].as_u64(), Some(1..=100))
                && ["left", "right", "top", "bottom", "gapX", "gapY"]
                    .iter()
                    .all(|k| self.sheet[*k]
                        .as_f64()
                        .is_some_and(|v| (0.0..=5080.).contains(&v)))
                && ["width", "height"].iter().all(|k| self.sheet[*k]
                    .as_f64()
                    .is_some_and(|v| v > 0. && v <= 5080.)),
            "Invalid print settings."
        );
        Ok(())
    }
}

impl Print {
    pub fn plan(mut self, db: &Connection, folder: &Path) -> Result<(Job, Value)> {
        let mut layout = resolve(db, folder, &self.design_id)?;
        if let Some(size) = self.box_size_mm {
            size.check()?;
            layout.design.box_size_mm = Some(size);
        }
        let ids = match self.specimen_ids.take() {
            Some(ids) => ids,
            None => db
                .prepare("SELECT specimen_id FROM label_queue ORDER BY position LIMIT 101")?
                .query_map([], |row| row.get(0))?
                .collect::<rusqlite::Result<Vec<i64>>>()?,
        };
        ensure!(
            (1..=100).contains(&ids.len()),
            "Select 1 to 100 specimens. Use specimen_ids to select part of a larger list."
        );
        ensure!(
            (1..=100).contains(&self.copies)
                && matches!(self.format.as_str(), "A3" | "A4" | "A5" | "A6")
                && matches!(self.mode.as_str(), "cut" | "paper")
                && self.margin_mm >= 0.
                && self.gap_mm >= 0.,
            "Invalid print settings."
        );
        let rows = ids
            .into_iter()
            .map(|id| specimen(db, id))
            .collect::<Result<Vec<_>>>()?;
        let mut result = editor("plan", json!({"layout":layout,"rows":rows,"options":self}))?;
        if let Some(issue) = result["error"].as_str() {
            bail!("{issue}");
        }
        let sheet = result
            .as_object_mut()
            .and_then(|m| m.remove("sheet"))
            .context("Missing sheet.")?;
        result["labels"] = json!(rows.len() * self.copies);
        let job = Job {
            layout,
            rows,
            sheet,
            mode: self.mode,
            marks: self.marks,
        };
        job.check()?;
        Ok((job, result))
    }
}

pub(crate) fn save(db: &mut Connection, layout: Layout, lang: Language) -> Result<()> {
    let tx = db.transaction()?;
    let mut library = label_data::library(&tx)?;
    if library.is_null() {
        library = json!({"version":1,"templates":[],"favorite":"Sammlungsdose","unreadable":[]});
    }
    let entries = library["templates"]
        .as_array_mut()
        .context("Ungültige Designbibliothek.")?;
    let names: Vec<_> = entries
        .iter()
        .filter_map(|t| t["name"].as_str().map(|name| json!({"name":name})))
        .collect();
    let saved = editor(
        "save",
        json!({"layout":layout, "names":names, "lang":lang.t("de", "en")}),
    )?;
    entries.insert(0, saved);
    label_data::store_library(&tx, library, false)?;
    tx.commit()?;
    Ok(())
}
