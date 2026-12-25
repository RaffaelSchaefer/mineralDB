use anyhow::{Context, Result};
use crystal_journey::Language;
use std::io::Write;
use tauri::{AppHandle, Manager};

// Das PDF-Programm liest die Datei möglicherweise erst nach der Rückkehr
// von open_path. Tauri gibt die Ressource beim Beenden der App wieder frei.
struct PrintPdf {
    path: tempfile::TempPath,
}
impl tauri::Resource for PrintPdf {}

fn print_pdf(bytes: &[u8], lang: Language) -> Result<PrintPdf> {
    let mut file = tempfile::Builder::new()
        .prefix(lang.t("Etiketten-", "Labels-"))
        .suffix(".pdf")
        .tempfile()?;
    file.write_all(bytes)?;
    Ok(PrintPdf {
        path: file.into_temp_path(),
    })
}

pub(super) fn open(app: &AppHandle, bytes: &[u8], lang: Language) -> Result<&'static str> {
    let pdf = print_pdf(bytes, lang).context("Die Druckdatei konnte nicht erstellt werden.")?;
    tauri_plugin_opener::open_path(&pdf.path, None::<&str>)
        .context("Die Etiketten konnten nicht im PDF-Programm geöffnet werden.")?;
    app.resources_table().add(pdf);
    Ok("opened")
}

#[test]
fn print_file_lives_until_resource_is_released() -> Result<()> {
    let bytes = b"%PDF-1.7\n%\xff\n%%EOF\r\n";
    let pdf = print_pdf(bytes, Language::En)?;
    let path = pdf.path.to_path_buf();
    assert!(path
        .file_name()
        .unwrap()
        .to_string_lossy()
        .starts_with("Labels-"));
    let mut resources = tauri::ResourceTable::default();
    let id = resources.add(pdf);
    assert!(path.extension().is_some_and(|ext| ext == "pdf"));
    assert_eq!(std::fs::read(&path)?, bytes);
    resources.close(id)?;
    assert!(!path.try_exists()?);
    Ok(())
}
