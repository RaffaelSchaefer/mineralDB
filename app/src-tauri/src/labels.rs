use anyhow::{ensure, Context, Result};
use crystal_journey::{files, Language};
use serde::Deserialize;
use tauri::{ipc::InvokeBody, AppHandle};

#[cfg(target_os = "macos")]
mod macos;
#[cfg(any(test, target_os = "windows"))]
mod print_size;
#[cfg(not(target_os = "macos"))]
mod viewer;
#[cfg(target_os = "windows")]
mod windows;

fn pdf_bytes(body: &InvokeBody) -> Result<Vec<u8>> {
    let bytes = match body {
        InvokeBody::Raw(bytes) => bytes.clone(),
        // Beim IPC-Fallback über postMessage kommt ein Byte-Array als JSON an.
        InvokeBody::Json(value) => Vec::<u8>::deserialize(value)
            .context("Die PDF-Datei konnte nicht übertragen werden.")?,
    };
    ensure!(
        bytes.starts_with(b"%PDF-") && bytes.trim_ascii_end().ends_with(b"%%EOF"),
        "Die PDF-Datei ist ungültig oder unvollständig."
    );
    Ok(bytes)
}

#[tauri::command]
pub async fn label_pdf(
    app: AppHandle,
    request: tauri::ipc::Request<'_>,
) -> Result<&'static str, String> {
    let save = match request
        .headers()
        .get("x-label-action")
        .and_then(|h| h.to_str().ok())
    {
        Some("save") => true,
        Some("open") => false,
        _ => return Err("Unbekannte Aktion für die Etiketten.".into()),
    };
    let bytes = pdf_bytes(request.body()).map_err(|e| e.to_string())?;
    let lang = Language::from_code(
        request
            .headers()
            .get("x-language")
            .and_then(|h| h.to_str().ok()),
    );
    tauri::async_runtime::spawn_blocking(move || {
        if !save {
            #[cfg(target_os = "macos")]
            return macos::print(&app, bytes, lang);
            #[cfg(target_os = "windows")]
            {
                use tauri::Manager;
                let owner = app
                    .get_webview_window("main")
                    .and_then(|window| window.hwnd().ok())
                    .unwrap_or_default();
                if let Some(result) = windows::print(owner, &bytes, lang)? {
                    return Ok(result);
                }
            }
            #[cfg(not(target_os = "macos"))]
            return viewer::open(&app, &bytes, lang);
        }
        let Some(path) = rfd::FileDialog::new()
            .add_filter(lang.t("PDF-Dokument", "PDF document"), &["pdf"])
            .set_file_name(lang.t("Etiketten.pdf", "Labels.pdf"))
            .save_file()
        else {
            return Ok("cancelled");
        };
        files::save_pdf(path, &bytes).context("Die PDF-Datei konnte nicht gespeichert werden.")?;
        Ok("saved")
    })
    .await
    .map_err(|e| e.to_string())?
    .map_err(|e| format!("{e:#}"))
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::fs;

    const PDF: &[u8] = b"%PDF-1.7\n%\xff\n%%EOF\r\n";

    #[test]
    fn accepts_raw_bytes_and_ipc_fallback_only_for_complete_pdfs() {
        assert_eq!(pdf_bytes(&InvokeBody::Raw(PDF.to_vec())).unwrap(), PDF);
        assert_eq!(
            pdf_bytes(&InvokeBody::Json(serde_json::json!(PDF))).unwrap(),
            PDF
        );
        for invalid in [
            b"".as_slice(),
            b"%%EOF",
            b"%PDF-1.7",
            b"%PDF-1.7\n%%EOFmore",
        ] {
            assert!(pdf_bytes(&InvokeBody::Raw(invalid.to_vec())).is_err());
        }
        assert!(pdf_bytes(&InvokeBody::Json(serde_json::json!([256]))).is_err());
    }

    #[test]
    fn saves_pdf_with_extension_without_replacing_files() -> Result<()> {
        let dir = tempfile::tempdir()?;
        for (name, output) in [("A", "A.pdf"), ("B.PDF", "B.PDF"), ("C.txt", "C.txt.pdf")] {
            files::save_pdf(dir.path().join(name), PDF)?;
            let path = dir.path().join(output);
            assert!(files::save_pdf(path.clone(), b"new").is_err());
            assert_eq!(fs::read(path)?, PDF);
        }
        Ok(())
    }
}
