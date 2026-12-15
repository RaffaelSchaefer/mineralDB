pub mod catalog;
pub mod files;
pub mod import;

use anyhow::{ensure, Result};
use rusqlite::Connection;
use serde::Deserialize;
use serde_json::{json, Value};
use std::{collections::HashSet, path::PathBuf};

pub struct Store {
    db: Connection,
    folder: PathBuf,
    picked: HashSet<String>,
}

#[derive(Deserialize)]
#[serde(tag = "action", rename_all = "camelCase")]
pub enum Request {
    Meta,
    Find {
        filter: catalog::Filter,
    },
    Rows {
        ids: Vec<i64>,
    },
    Detail {
        id: i64,
    },
    Duplicate {
        code: String,
        id: Option<i64>,
    },
    Save {
        id: Option<i64>,
        fields: catalog::Fields,
        confirmed: bool,
        paths: Vec<String>,
    },
    Locate {
        id: i64,
        lat: Option<f64>,
        lon: Option<f64>,
    },
    Unlink {
        id: i64,
    },
    ChoosePhotos,
    Import,
    Backup,
    Restore,
    Export {
        ids: Vec<i64>,
    },
}

impl Store {
    pub fn new(folder: PathBuf) -> Result<Self> {
        std::fs::create_dir_all(&folder)?;
        let db = catalog::open(&folder.join("Mineralien.sqlite"))?;
        Ok(Self {
            db,
            folder,
            picked: HashSet::new(),
        })
    }
    pub fn photo_path(&self, id: i64) -> Result<PathBuf> {
        let path: String = self
            .db
            .query_row("SELECT path FROM photo WHERE id=?", [id], |r| r.get(0))?;
        Ok(path.into())
    }
    pub fn execute(&mut self, req: Request) -> Result<Value> {
        use Request::*;
        let db = &mut self.db;
        let dialog = rfd::FileDialog::new;
        Ok(match req {
            Meta => catalog::meta(db)?,
            Find { filter } => json!(catalog::find(db, filter)?),
            Rows { ids } => json!(catalog::rows(db, ids)?),
            Detail { id } => catalog::detail(db, id)?,
            Duplicate { code, id } => json!(catalog::duplicate(db, &code, id)?),
            Save {
                id,
                fields,
                confirmed,
                paths,
            } => {
                ensure!(
                    paths.iter().all(|p| self.picked.contains(p)),
                    "Bitte die Fotos erneut auswählen."
                );
                let id = catalog::save(db, id, fields, confirmed, &paths)?;
                self.picked.clear();
                json!(id)
            }
            Locate { id, lat, lon } => {
                ensure!(
                    db.execute(
                        "UPDATE place SET lat=?,lon=? WHERE id=?",
                        rusqlite::params![lat, lon, id]
                    )? == 1,
                    "Fundort nicht gefunden."
                );
                Value::Null
            }
            Unlink { id } => {
                db.execute("DELETE FROM photo WHERE id=?", [id])?;
                Value::Null
            }
            ChoosePhotos => {
                let files = dialog()
                    .add_filter("Fotos", &["jpg", "jpeg", "png", "webp"])
                    .pick_files()
                    .unwrap_or_default();
                let paths: Vec<_> = files
                    .into_iter()
                    .map(|p| p.to_string_lossy().into_owned())
                    .collect();
                self.picked.extend(paths.iter().cloned());
                json!(paths)
            }
            Import => {
                let Some(path) = dialog().add_filter("Sammlung", &["json"]).pick_file() else {
                    return Ok(Value::Null);
                };
                json!(import::import(db, &path)?)
            }
            Backup => {
                let Some(path) = dialog()
                    .add_filter("SQLite", &["sqlite"])
                    .set_file_name(format!("Mineralien-{}.sqlite", files::stamp()))
                    .save_file()
                else {
                    return Ok(Value::Null);
                };
                files::backup(db, &path)?;
                json!(path)
            }
            Restore => {
                let Some(path) = dialog().add_filter("SQLite", &["sqlite"]).pick_file() else {
                    return Ok(Value::Null);
                };
                json!(files::restore(db, &path, &self.folder)?)
            }
            Export { ids } => {
                let Some(path) = dialog()
                    .add_filter("CSV", &["csv"])
                    .set_file_name("Mineralien.csv")
                    .save_file()
                else {
                    return Ok(Value::Null);
                };
                files::export(db, &path, &ids)?;
                json!(path)
            }
        })
    }
}
