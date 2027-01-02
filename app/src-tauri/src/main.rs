#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]
mod labels;

use anyhow::Context;
use crystal_journey::{files, Language, Request, Store};
use serde::{Deserialize, Serialize};
use std::sync::{Arc, Mutex};
use tauri::{Manager, State};
use tauri_plugin_updater::UpdaterExt;
type Database = Arc<Mutex<Store>>;

#[tauri::command]
async fn request(
    state: State<'_, Database>,
    req: Request,
    language: Option<String>,
) -> Result<serde_json::Value, String> {
    let db = state.inner().clone();
    let lang = Language::from_code(language.as_deref());
    tauri::async_runtime::spawn_blocking(move || {
        db.lock()
            .map_err(|_| "Datenbank nicht verfügbar.")?
            .execute_in(req, lang)
            .map_err(|e| format!("{e:#}"))
    })
    .await
    .map_err(|e| e.to_string())?
}

#[tauri::command]
async fn photo(
    state: State<'_, Database>,
    id: i64,
    thumb: bool,
) -> Result<tauri::ipc::Response, String> {
    let db = state.inner().clone();
    tauri::async_runtime::spawn_blocking(move || {
        let path = db
            .lock()
            .map_err(|_| "Datenbank nicht verfügbar.")?
            .photo_path(id)
            .map_err(|e| e.to_string())?;
        files::image(&path, thumb)
            .map(tauri::ipc::Response::new)
            .map_err(|e| format!("{e:#}"))
    })
    .await
    .map_err(|e| e.to_string())?
}

// Nur für lokale Etiketten. None bedeutet kein sichtbares Foto, ein
// Lesefehler führt zu einem Hinweis im Druckauftrag.
#[tauri::command]
async fn label_photo(state: State<'_, Database>, id: i64) -> Result<Option<String>, &'static str> {
    use base64::{prelude::BASE64_STANDARD, Engine};
    let db = state.inner().clone();
    const ERROR: &str = "Stufenfoto nicht verfügbar.";
    tauri::async_runtime::spawn_blocking(move || {
        let path = db
            .lock()
            .map_err(|_| ERROR)?
            .label_photo_path(id)
            .map_err(|_| ERROR)?;
        let Some(path) = path else { return Ok(None) };
        let bytes = files::label_image(&path).map_err(|_| ERROR)?;
        Ok(Some(format!(
            "data:image/jpeg;base64,{}",
            BASE64_STANDARD.encode(bytes)
        )))
    })
    .await
    .map_err(|_| ERROR)?
}

#[derive(Serialize)]
struct AvailableUpdate {
    version: String,
    preview: Option<UpdatePreview>,
}

#[derive(Deserialize, Serialize)]
struct UpdatePreview {
    features: Vec<UpdateFeature>,
    fixes: u32,
}

#[derive(Deserialize, Serialize)]
struct UpdateFeature {
    de: String,
    en: String,
}

fn available_update(version: String, manifest: &serde_json::Value) -> AvailableUpdate {
    AvailableUpdate {
        version,
        // Auch ältere Manifeste und solche mit ungültiger Vorschau bleiben installierbar.
        preview: UpdatePreview::deserialize(&manifest["preview"]).ok(),
    }
}

// Die Liste der Versionen (latest.json) liegt am neuesten Release auf GitHub. Das Plugin prüft
// jedes Paket gegen plugins.updater.pubkey, Vorabversionen überspringt releases/latest.
#[tauri::command]
async fn check_update(app: tauri::AppHandle) -> Result<Option<AvailableUpdate>, String> {
    let update = app.updater().map_err(update_error)?.check().await;
    Ok(update
        .map_err(update_error)?
        .map(|update| available_update(update.version, &update.raw_json)))
}

#[tauri::command]
async fn install_update(app: tauri::AppHandle) -> Result<(), String> {
    // ponytail: noch einmal nachsehen statt das Update aus check_update zu merken.
    let update = app.updater().map_err(update_error)?.check().await;
    let Some(update) = update.map_err(update_error)? else {
        return Ok(());
    };
    // ponytail: kein Fortschritt, das Paket ist klein. Ein Channel wie in jelly, wenn das Laden zu lange dauert.
    update
        .download_and_install(|_, _| {}, || {})
        .await
        .map_err(update_error)?;
    // Unter Windows beendet schon der Installer die App und startet sie neu.
    app.restart()
}

fn update_error(error: tauri_plugin_updater::Error) -> String {
    format!("Das Update hat nicht geklappt: {error}")
}

/// Muss vor Fenster, Einzelinstanz und `Store` laufen. Der Ordner entspricht `app_local_data_dir`.
fn serve_mcp(identifier: &str) -> anyhow::Result<()> {
    let folder = dirs::data_local_dir().context("Kein Datenordner gefunden.")?;
    crystal_journey::mcp::serve(folder.join(identifier))
}

fn main() {
    // Vor der Einzelinstanz starten, ohne WebView oder Sammlung zu öffnen.
    #[cfg(target_os = "windows")]
    if labels::print_worker::run_if_requested() {
        return;
    }
    let context = tauri::generate_context!();
    if std::env::args_os().any(|arg| arg == "--mcp") {
        if let Err(error) = serve_mcp(&context.config().identifier) {
            // stdout gehört dem Protokoll.
            eprintln!("{error:#}");
            std::process::exit(1);
        }
        return;
    }
    tauri::Builder::default()
        .plugin(tauri_plugin_updater::Builder::new().build())
        .plugin(tauri_plugin_single_instance::init(|app, _, _| {
            if let Some(window) = app.get_webview_window("main") {
                let _ = window.unminimize();
                let _ = window.set_focus();
            }
        }))
        .setup(|app| {
            let folder = app.path().app_local_data_dir()?;
            // Bei einem fehlgeschlagenen Upgrade ist die Oberfläche noch nicht verfügbar.
            match Store::new(folder.clone()) {
                Ok(store) => {
                    app.manage(Arc::new(Mutex::new(store)));
                }
                Err(error) => {
                    rfd::MessageDialog::new()
                        .set_title("Crystal journey")
                        .set_level(rfd::MessageLevel::Error)
                        .set_description(format!(
                            "Die Sammlung konnte nicht geöffnet werden. Bitte prüfe den freien Speicherplatz und die Schreibrechte im Datenordner.\n\n\
                             Could not open the collection. Check free disk space and write permissions in the data folder.\n\n{}\n\n{error:#}",
                            folder.display()
                        ))
                        .show();
                    app.handle().exit(1);
                }
            }
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            request,
            photo,
            label_photo,
            labels::label_pdf,
            check_update,
            install_update
        ])
        .run(context)
        .expect("Crystal journey konnte nicht gestartet werden");
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::{json, to_value};
    use tauri_plugin_updater::RemoteRelease;

    #[test]
    fn update_preview_is_optional_and_independent_of_the_installer() {
        let mut manifest = json!({
            "version": "2.0.0",
            "platforms": {
                "darwin-aarch64": {"url": "https://example.org/app.tar.gz", "signature": "test"}
            }
        });
        let read = |raw: &serde_json::Value| {
            let release = RemoteRelease::deserialize(raw).unwrap();
            to_value(available_update(release.version.to_string(), raw)).unwrap()
        };
        let without_preview = json!({"version": "2.0.0", "preview": null});
        assert_eq!(read(&manifest), without_preview);
        manifest["preview"] = json!({"features": [], "fixes": -1});
        assert_eq!(read(&manifest), without_preview);
        manifest["preview"] = json!({
            "features": [{"de": "Eigene Felder", "en": "Custom fields"}],
            "fixes": 3
        });
        assert_eq!(
            read(&manifest),
            json!({"version": "2.0.0", "preview": manifest["preview"]})
        );
    }
}
