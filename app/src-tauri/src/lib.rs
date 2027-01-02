mod atlas;
pub mod catalog;
mod countries;
mod custom_fields;
mod feedback;
pub mod files;
mod html_export;
pub mod import;
pub mod index;
pub mod label_data;
mod label_png;
mod locations;
pub mod mcp;
mod mcp_custom;
mod mcp_labels;
mod mcp_localities;
mod mcp_render;
mod mineral_edits;
mod proposals;
pub mod suggestions;
pub mod trash;

use anyhow::{ensure, Context, Result};
use rmcp::schemars;
use rusqlite::Connection;
use serde::Deserialize;
use serde_json::{json, Value};
use std::{
    collections::{BTreeMap, HashSet},
    fs,
    path::{Path, PathBuf},
};

/// Nur für den aktuellen Aufruf. Pfade der Datenbank und Eingaben bleiben sprachunabhängig.
#[derive(Clone, Copy, Default, Deserialize, serde::Serialize, schemars::JsonSchema)]
#[serde(rename_all = "lowercase")]
#[schemars(inline)]
pub enum Language {
    #[default]
    De,
    En,
}

impl Language {
    pub fn from_code(code: Option<&str>) -> Self {
        match code {
            Some("en") => Self::En,
            _ => Self::De,
        }
    }

    pub fn t(self, de: &'static str, en: &'static str) -> &'static str {
        match self {
            Self::De => de,
            Self::En => en,
        }
    }

    fn minerals(self) -> &'static str {
        self.t("Mineralien", "Minerals")
    }

    fn unassigned_photos(self) -> &'static str {
        self.t("Fotos ohne Zuordnung", "Unassigned photos")
    }
}

pub struct Store {
    db: Connection,
    folder: PathBuf,
    picked: HashSet<String>,
    // Nur die Auswahl der laufenden Einrichtung. Bis zum Import bleibt die Sammlung unverändert.
    table: Option<import::Table>,
    import_folder: Option<PathBuf>,
    /// Fotos, die der letzte Lauf des Fotoindex keiner Stufe zuordnen konnte.
    unassigned: Vec<index::Unassigned>,
    html: Option<html_export::Export>,
}

#[derive(Deserialize)]
#[serde(
    tag = "action",
    rename_all = "camelCase",
    rename_all_fields = "camelCase"
)]
pub enum Request {
    Meta,
    Find {
        filter: catalog::Filter,
    },
    FilterValues {
        field: catalog::FilterField,
        term: String,
    },
    Rows {
        ids: Vec<i64>,
    },
    LabelRows {
        ids: Vec<i64>,
    },
    LabelRowsWithFields {
        ids: Vec<i64>,
        field_ids: Vec<i64>,
    },
    LabelQueue,
    ChangeLabelQueue {
        ids: Vec<i64>,
        remove: bool,
    },
    AssignLabelSize {
        ids: Vec<i64>,
        size: Option<label_data::Size>,
    },
    LabelLibrary,
    StoreLabelLibrary {
        document: Value,
        #[serde(default)]
        migrate: bool,
    },
    ExportLabelDesign {
        document: Value,
    },
    Detail {
        id: i64,
    },
    MoveToTrash {
        id: i64,
    },
    Trash,
    Recover {
        id: i64,
    },
    PurgeExpired,
    Duplicate {
        code: String,
        id: Option<i64>,
    },
    Suggestions {
        field: suggestions::Field,
        id: Option<i64>,
        context: suggestions::Context,
    },
    Save {
        id: Option<i64>,
        fields: catalog::Fields,
        label: Option<label_data::Label>,
        #[serde(default)]
        custom_values: BTreeMap<String, String>,
        confirmed: bool,
        paths: Vec<String>,
    },
    SaveMineralEdit {
        key: String,
        from_key: Option<String>,
        #[serde(flatten)]
        edit: mineral_edits::Edit,
    },
    SaveCustomField(custom_fields::Definition),
    DeleteCustomField {
        id: i64,
        count: i64,
    },
    SetCustomColumns {
        ids: Vec<i64>,
    },
    Locate {
        id: i64,
        lat: Option<f64>,
        lon: Option<f64>,
    },
    ApplyLocations {
        locations: Vec<locations::Location>,
    },
    UndoLocations,
    OpenLocationSource {
        url: String,
    },
    AtlasUrl {
        id: i64,
    },
    SetAtlasUrl {
        id: i64,
        url: Option<String>,
    },
    OpenAtlas {
        url: String,
    },
    OpenFeedback {
        kind: feedback::Kind,
    },
    Unlink {
        id: i64,
    },
    SetPhoto {
        id: i64,
        favorite: Option<bool>,
        hidden: Option<bool>,
    },
    ShowHidden {
        show: bool,
    },
    /// Freigaben für den KI-Assistenten, siehe `mcp`.
    AllowMcp {
        access: Option<mcp::Access>,
        acquisition: Option<bool>,
        custom_fields: Option<bool>,
    },
    McpHtmlFolder {
        clear: bool,
    },
    /// Offene Vorschläge des Assistenten, nur ihre Namen.
    ProposalNames,
    Proposals,
    AcceptProposals {
        names: Vec<String>,
        confirmed: bool,
    },
    DiscardProposals {
        names: Vec<String>,
    },
    ChoosePhotos,
    ChooseFolder,
    IndexPhotos,
    SaveUnassigned,
    ChooseTable,
    ConfigureTable {
        sheet: usize,
        header: Option<usize>,
        csv: Option<import::CsvOptions>,
    },
    SampleTable {
        mapping: import::Mapping,
        index: Option<usize>,
        row: Option<usize>,
    },
    CheckTable {
        mapping: import::Mapping,
    },
    ChooseImportFolder,
    PreviewImport {
        folder: Option<PathBuf>,
    },
    Import {
        folder: Option<PathBuf>,
        link_photos: bool,
        #[serde(default)]
        relocate: bool,
        #[serde(default)]
        index_photos: bool,
    },
    CancelImport,
    DismissImport,
    Backup,
    Restore,
    Export {
        ids: Vec<i64>,
    },
    HtmlExport(html_export::Action),
}

const DATABASE: &str = "Mineralien.sqlite";
const SHOW_HIDDEN: &str = "AusgeblendeteFotos.anzeigen";
const ONBOARDING: &str = "Einrichtung.offen";

/// Geräteeinstellungen liegen als leere Dateien neben der Datenbank.
fn mark(path: &Path, on: bool) -> Result<()> {
    if on {
        fs::write(path, [])?;
    } else if path.try_exists()? {
        fs::remove_file(path)?;
    }
    Ok(())
}

fn choose_workbook(name: &str, lang: Language) -> Option<PathBuf> {
    let path = rfd::FileDialog::new()
        .add_filter(lang.t("Excel-Arbeitsmappe", "Excel workbook"), &["xlsx"])
        .set_file_name(format!("{name}.xlsx"))
        .save_file()?;
    if path
        .extension()
        .is_some_and(|ext| ext.eq_ignore_ascii_case("xlsx"))
    {
        Some(path)
    } else {
        Some(path.with_added_extension("xlsx"))
    }
}

impl Store {
    pub fn new(folder: PathBuf) -> Result<Self> {
        std::fs::create_dir_all(&folder)?;
        let path = folder.join(DATABASE);
        // Auch eine leere Datenbank aus einer früheren Version gilt als eingerichtet.
        if !path.try_exists()? {
            fs::write(folder.join(ONBOARDING), [])?;
        }
        let db = catalog::open(&path)?;
        if folder.join(SHOW_HIDDEN).is_file() {
            db.execute("UPDATE photo_preferences SET show_hidden=1", [])?;
        }
        Ok(Self {
            db,
            folder,
            picked: HashSet::new(),
            table: None,
            import_folder: None,
            unassigned: Vec::new(),
            html: None,
        })
    }
    pub fn photo_path(&self, id: i64) -> Result<PathBuf> {
        catalog::photo_path(&self.db, id)
    }
    /// Für den lokalen Etikettendruck gilt die Reihenfolge der Galerie, aber
    /// niemals deren gerätebezogene Einstellung zum Anzeigen versteckter Fotos.
    pub fn label_photo_path(&self, specimen_id: i64) -> Result<Option<PathBuf>> {
        use rusqlite::OptionalExtension;
        let path = self
            .db
            .query_row(
                "SELECT path FROM active_photo WHERE specimen_id=? AND hidden=0
                 ORDER BY favorite DESC,id LIMIT 1",
                [specimen_id],
                |r| r.get::<_, String>(0),
            )
            .optional()?;
        Ok(path.map(PathBuf::from))
    }
    /// Übernimmt die native Dateiauswahl. Der Webview erhält nur die Zusammenfassung.
    pub fn select_table(&mut self, path: &Path) -> Result<Value> {
        ensure!(
            !self
                .db
                .prepare("SELECT 1 FROM active_specimen")?
                .exists([])?,
            "Ein Erstimport ist nur in eine leere Sammlung möglich."
        );
        let table = import::Table::open(path)?;
        let info = table.info();
        self.table = Some(table);
        Ok(info)
    }

    pub fn select_import_folder(&mut self, path: PathBuf) -> Value {
        self.import_folder = Some(path);
        json!(self.import_folder)
    }

    fn restore(&mut self, selected: Option<PathBuf>) -> Result<Value> {
        let Some(path) = selected else {
            return Ok(Value::Null);
        };
        let safety = files::restore(&mut self.db, &path, &self.folder)?;
        self.unassigned.clear();
        self.html = None;
        self.picked.clear();
        self.import_folder = None;
        self.table = None;
        // Auch eine leere Sicherung schließt die Einrichtung ab.
        let _ = fs::remove_file(self.folder.join(ONBOARDING));
        Ok(json!(safety))
    }

    pub fn execute(&mut self, req: Request) -> Result<Value> {
        self.execute_in(req, Language::default())
    }

    pub fn execute_in(&mut self, req: Request, lang: Language) -> Result<Value> {
        use Request::*;
        let db = &mut self.db;
        let dialog = rfd::FileDialog::new;
        // Der Fotoordner steht neben der Datenbank und stammt immer aus dem Auswahldialog.
        let setting = self.folder.join("Fotoordner.txt");
        let pending = self.folder.join(ONBOARDING);
        let import_source = |folder: Option<&Path>| {
            // Nur den angezeigten Ordner verwenden, auch nach einem Neuladen der Oberfläche.
            if let Some(path) = folder {
                ensure!(
                    self.import_folder.as_deref() == Some(path)
                        || fs::read_to_string(&setting)
                            .is_ok_and(|saved| Path::new(&saved) == path),
                    "Bitte den Fotoordner erneut auswählen."
                );
            }
            self.table.as_ref().context("Bitte eine Tabelle auswählen.")
        };
        Ok(match req {
            Meta => {
                let mut meta = catalog::meta(db)?;
                meta["mineralEdits"] = json!(mineral_edits::list(db, lang)?);
                meta["onboarding"] =
                    json!(meta["count"] == 0 && meta["trashed"] == 0 && pending.is_file());
                meta["folder"] = json!(fs::read_to_string(&setting).ok());
                meta["unassigned"] = json!(self.unassigned.len());
                meta["mcp"] = json!({
                    "access": mcp::Access::of(&self.folder),
                    "acquisition": self.folder.join(mcp::ACQUISITION).is_file(),
                    "customFields": self.folder.join(mcp::CUSTOM_FIELDS).is_file(),
                    "htmlExportFolder": mcp::html_folder(&self.folder),
                    "command": mcp::command(),
                });
                meta
            }
            Find { filter } => json!(catalog::find(db, filter)?),
            FilterValues { field, term } => json!(catalog::filter_values(db, field, &term)?),
            Rows { ids } => json!(catalog::rows(db, ids)?),
            HtmlExport(action) => action.execute(db, &mut self.html, lang)?,
            LabelRows { ids } => label_data::rows(db, &ids)?,
            LabelRowsWithFields { ids, field_ids } => {
                label_data::rows_with_fields(db, &ids, &field_ids)?
            }
            LabelQueue => label_data::queue(db)?,
            ChangeLabelQueue { ids, remove } => json!(label_data::change_queue(db, &ids, remove)?),
            AssignLabelSize { ids, size } => {
                label_data::assign(db, &ids, size)?;
                Value::Null
            }
            LabelLibrary => label_data::library(db)?,
            StoreLabelLibrary { document, migrate } => {
                json!(label_data::store_library(db, document, migrate)?)
            }
            ExportLabelDesign { document } => {
                let Some(path) = dialog()
                    .add_filter("JSON", &["json"])
                    .set_file_name(lang.t("Etikett.json", "Label.json"))
                    .save_file()
                else {
                    return Ok(Value::Null);
                };
                json!(files::save_design(path, &document)?)
            }
            Detail { id } => catalog::detail(db, id)?,
            MoveToTrash { id } => {
                trash::move_to_trash(db, id)?;
                Value::Null
            }
            Trash => {
                trash::purge_expired(db)?;
                json!(trash::list(db)?)
            }
            Recover { id } => {
                trash::recover(db, id)?;
                Value::Null
            }
            PurgeExpired => json!(trash::purge_expired(db)?),
            Duplicate { code, id } => json!(catalog::duplicate(db, &code, id)?),
            Suggestions { field, id, context } => {
                json!(suggestions::suggestions(db, field, id, context)?)
            }
            Save {
                id,
                fields,
                label,
                custom_values,
                confirmed,
                paths,
            } => {
                ensure!(
                    paths.iter().all(|p| self.picked.contains(p)),
                    "Bitte die Fotos erneut auswählen."
                );
                let id = catalog::save_with(db, id, fields, confirmed, &paths, |tx, id| {
                    if let Some(label) = label {
                        label.save(tx, id)?;
                    }
                    custom_fields::save_values(tx, id, &custom_values, lang)
                })?;
                self.picked.clear();
                json!(id)
            }
            SaveMineralEdit {
                key,
                from_key,
                edit,
            } => {
                mineral_edits::save(db, &key, from_key.as_deref(), edit, lang)?;
                Value::Null
            }
            SaveCustomField(field) => json!(custom_fields::save(db, field, lang)?),
            DeleteCustomField { id, count } => {
                custom_fields::delete(db, id, count, lang)?;
                Value::Null
            }
            SetCustomColumns { ids } => {
                custom_fields::set_columns(db, &ids, lang)?;
                Value::Null
            }
            Locate { id, lat, lon } => {
                locations::locate(db, id, lat, lon)?;
                Value::Null
            }
            ApplyLocations { locations } => locations::apply(db, &locations)?,
            UndoLocations => json!(locations::undo(db)?),
            OpenLocationSource { url } => {
                locations::open(&url)?;
                Value::Null
            }
            AtlasUrl { id } => json!(db.query_row(
                "SELECT atlas_url FROM place WHERE id=?",
                [id],
                |row| row.get::<_, Option<String>>(0),
            )?),
            SetAtlasUrl { id, url } => json!(atlas::set(db, id, url.as_deref())?),
            OpenAtlas { url } => {
                atlas::open(&url)?;
                Value::Null
            }
            OpenFeedback { kind } => {
                feedback::open(kind, lang)?;
                Value::Null
            }
            Unlink { id } => {
                db.execute(
                    "DELETE FROM photo WHERE id=? AND specimen_id NOT IN (SELECT specimen_id FROM trash)",
                    [id],
                )?;
                Value::Null
            }
            SetPhoto {
                id,
                favorite,
                hidden,
            } => {
                ensure!(
                    db.execute(
                        "UPDATE photo SET favorite=coalesce(?,favorite),hidden=coalesce(?,hidden)
                        WHERE id=? AND specimen_id NOT IN (SELECT specimen_id FROM trash)",
                        rusqlite::params![favorite, hidden, id]
                    )? == 1,
                    "Foto nicht gefunden."
                );
                Value::Null
            }
            ShowHidden { show } => {
                mark(&self.folder.join(SHOW_HIDDEN), show)?;
                db.execute("UPDATE photo_preferences SET show_hidden=?", [show])?;
                Value::Null
            }
            AllowMcp {
                access,
                acquisition,
                custom_fields,
            } => {
                use mcp::Access;
                let _grant = mcp::lock_grant(&self.folder)?;
                let previous = Access::of(&self.folder);
                // Beim Einschalten gibt es noch keine Sperrdatei. Eine verwaiste
                // Freigabe muss deshalb vor dem ersten möglichen Aufruf weg sein.
                if previous != Access::Suggest && access.is_some() {
                    mark(&self.folder.join(mcp::HTML_FOLDER), false)?;
                }
                let [enabled, suggest, shared, custom] = [
                    mcp::ENABLED,
                    mcp::SUGGEST,
                    mcp::ACQUISITION,
                    mcp::CUSTOM_FIELDS,
                ]
                .map(|name| self.folder.join(name));
                let before =
                    [&enabled, &suggest, &shared, &custom].map(|path| (path, path.is_file()));
                let change = || {
                    if let Some(access) = access {
                        mark(&enabled, access != Access::Off)?;
                        mark(&suggest, access == Access::Suggest)?;
                    }
                    if let Some(acquisition) = acquisition {
                        mark(&shared, acquisition)?;
                    }
                    if let Some(allowed) = custom_fields {
                        mark(&custom, allowed)?;
                    }
                    if previous == Access::Suggest
                        && access.is_some_and(|next| next != Access::Suggest)
                    {
                        mark(&self.folder.join(mcp::HTML_FOLDER), false)?;
                    }
                    Ok(())
                };
                let changed: Result<()> = change();
                if changed.is_err() {
                    // Eine halbe Änderung gilt nicht. Lässt sich der alte Stand nicht herstellen,
                    // bleibt der Zugriff aus.
                    if before.iter().any(|(path, on)| mark(path, *on).is_err()) {
                        let _ = fs::remove_file(&enabled);
                    }
                }
                changed?;
                Value::Null
            }
            McpHtmlFolder { clear } => {
                if clear {
                    mcp::set_html_folder(&self.folder, None)?;
                } else if let Some(path) = dialog()
                    .set_title(lang.t(
                        "Ordner für HTML-Exporte freigeben",
                        "Allow folder for HTML exports",
                    ))
                    .pick_folder()
                {
                    mcp::set_html_folder(&self.folder, Some(&path))?;
                }
                Value::Null
            }
            ProposalNames => json!(proposals::waiting(&self.folder)?),
            Proposals => json!(proposals::list(db, &self.folder)?),
            AcceptProposals { names, confirmed } => {
                proposals::accept(db, &self.folder, &names, confirmed, lang)?
            }
            DiscardProposals { names } => {
                proposals::discard(&self.folder, &names)?;
                Value::Null
            }
            ChoosePhotos => {
                let files = dialog()
                    .add_filter(lang.t("Fotos", "Photos"), &["jpg", "jpeg", "png", "webp"])
                    .pick_files()
                    .unwrap_or_default();
                let paths: Vec<_> = files
                    .into_iter()
                    .map(|p| p.to_string_lossy().into_owned())
                    .collect();
                self.picked.extend(paths.iter().cloned());
                json!(paths)
            }
            ChooseFolder => {
                let Some(path) = dialog().pick_folder() else {
                    return Ok(Value::Null);
                };
                fs::write(&setting, path.to_string_lossy().as_bytes())?;
                json!(path)
            }
            IndexPhotos => {
                let folder =
                    fs::read_to_string(&setting).context("Bitte zuerst den Fotoordner wählen.")?;
                let (done, open) = index::index(db, folder.as_ref())?;
                self.unassigned = open;
                json!(done)
            }
            SaveUnassigned => {
                let Some(path) = choose_workbook(lang.unassigned_photos(), lang) else {
                    return Ok(Value::Null);
                };
                files::unassigned_in(&path, &self.unassigned, lang)?;
                json!(path)
            }
            ChooseTable => {
                let Some(path) = dialog()
                    .add_filter(lang.t("Sammlung", "Collection"), &["xlsx", "ods", "csv"])
                    .pick_file()
                else {
                    return Ok(Value::Null);
                };
                self.select_table(&path)?
            }
            ConfigureTable { sheet, header, csv } => self
                .table
                .as_mut()
                .context("Bitte eine Tabelle auswählen.")?
                .configure(sheet, header, csv)?,
            SampleTable {
                mapping,
                index,
                row,
            } => self
                .table
                .as_ref()
                .context("Bitte eine Tabelle auswählen.")?
                .sample(mapping, index, row, lang)?,
            CheckTable { mapping } => self
                .table
                .as_mut()
                .context("Bitte eine Tabelle auswählen.")?
                .check(mapping)?,
            ChooseImportFolder => {
                let Some(path) = dialog().pick_folder() else {
                    return Ok(Value::Null);
                };
                self.select_import_folder(path)
            }
            PreviewImport { folder } => {
                let table = import_source(folder.as_deref())?;
                json!(table.preview(folder.as_deref())?)
            }
            Import {
                folder,
                link_photos,
                relocate,
                index_photos,
            } => {
                ensure!(
                    folder.is_some() || !(relocate || index_photos),
                    "Bitte den Fotoordner erneut auswählen."
                );
                let table = import_source(folder.as_deref())?;
                let source = folder.as_deref().filter(|_| relocate);
                let index_folder = folder.as_deref().filter(|_| index_photos);
                let mut result = json!(table.import_for_setup(
                    db,
                    link_photos,
                    source,
                    index_folder.is_some()
                )?);
                // Nach dem Commit darf ein Fehler beim Speichern der Einstellung
                // keinen zweiten Import nahelegen. Auch der Bestand beendet den Erststart.
                let selected = self
                    .import_folder
                    .take()
                    .filter(|path| Some(path) == folder.as_ref());
                let failed = selected.is_some_and(|path| {
                    fs::write(&setting, path.to_string_lossy().as_bytes()).is_err()
                });
                result["folderError"] = json!(failed);
                self.table = None;
                let _ = fs::remove_file(pending);
                // Das Umleiten der Fotoverweise erlaubt keinen zusätzlichen Ordnerscan.
                self.unassigned.clear();
                if let Some(path) = index_folder {
                    match index::index(db, path) {
                        Ok((done, open)) => {
                            self.unassigned = open;
                            result["index"] = json!(done);
                        }
                        Err(error) => result["indexError"] = json!(format!("{error:#}")),
                    }
                }
                result
            }
            CancelImport | DismissImport => {
                // Ein abgebrochener Import lässt die Ersteinrichtung offen.
                if matches!(req, DismissImport) && pending.try_exists()? {
                    fs::remove_file(pending)
                        .context("Die Einrichtung konnte nicht abgeschlossen werden.")?;
                }
                self.import_folder = None;
                self.table = None;
                Value::Null
            }
            Backup => {
                let Some(path) = dialog()
                    .add_filter("SQLite", &["sqlite"])
                    .set_file_name(format!("{}-{}.sqlite", lang.minerals(), files::stamp()))
                    .save_file()
                else {
                    return Ok(Value::Null);
                };
                files::backup(db, &path)?;
                json!(path)
            }
            Restore => self.restore(dialog().add_filter("SQLite", &["sqlite"]).pick_file())?,
            Export { ids } => {
                let Some(path) = choose_workbook(lang.minerals(), lang) else {
                    return Ok(Value::Null);
                };
                files::export_in(db, &path, &ids, lang)?;
                json!(path)
            }
        })
    }
}

#[test]
fn onboarding_only_finishes_after_a_successful_restore_even_if_empty() -> Result<()> {
    let dir = tempfile::tempdir()?;
    let start = || Store::new(dir.path().into());
    let mut store = start()?;
    let empty = dir.path().join("empty.sqlite");
    files::backup(&store.db, &empty)?;
    store.select_import_folder(dir.path().into());
    assert_eq!(store.restore(None)?, Value::Null);
    assert!(store
        .restore(Some(dir.path().join("missing.sqlite")))
        .is_err());
    assert_eq!(store.execute(Request::Meta)?["onboarding"], true);
    assert_eq!(store.import_folder.as_deref(), Some(dir.path()));

    let safety = store.restore(Some(empty))?;
    assert!(Path::new(safety.as_str().unwrap()).is_file());
    assert!(store.import_folder.is_none());
    drop(store);
    let meta = start()?.execute(Request::Meta)?;
    assert_eq!(meta["count"], 0);
    assert_eq!(meta["onboarding"], false);
    Ok(())
}
