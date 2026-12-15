#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]
use mineraliensammlung::{files, Request, Store};
use std::sync::{Arc, Mutex};
use tauri::{Manager, State};
type Database = Arc<Mutex<Store>>;

#[tauri::command]
async fn request(state: State<'_, Database>, req: Request) -> Result<serde_json::Value, String> {
    let db = state.inner().clone();
    tauri::async_runtime::spawn_blocking(move || {
        db.lock()
            .map_err(|_| "Datenbank nicht verfügbar.")?
            .execute(req)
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

fn main() {
    tauri::Builder::default()
        .plugin(tauri_plugin_single_instance::init(|app, _, _| {
            if let Some(window) = app.get_webview_window("main") {
                let _ = window.unminimize();
                let _ = window.set_focus();
            }
        }))
        .setup(|app| {
            let folder = app.path().app_local_data_dir()?;
            app.manage(Arc::new(Mutex::new(Store::new(folder)?)));
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![request, photo])
        .run(tauri::generate_context!())
        .expect("Mineraliensammlung konnte nicht gestartet werden");
}
