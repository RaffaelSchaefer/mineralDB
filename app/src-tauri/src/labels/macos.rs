use anyhow::{ensure, Context, Result};
use crystal_journey::Language;
use objc2::{rc::Retained, AnyThread, MainThreadMarker};
use objc2_app_kit::NSPrintInfo;
use objc2_foundation::{NSData, NSSize, NSString};
use objc2_pdf_kit::{PDFDisplayBox, PDFDocument, PDFPrintScalingMode};
use tauri::AppHandle;

pub(super) fn print(app: &AppHandle, bytes: Vec<u8>, lang: Language) -> Result<&'static str> {
    let (send, receive) = std::sync::mpsc::channel();
    app.run_on_main_thread(move || {
        let _ = send.send(run_dialog(bytes, lang));
    })
    .context("Der Druckdialog konnte nicht gestartet werden.")?;
    receive
        .recv()
        .context("Der Druckdialog wurde unterbrochen.")?
}

fn print_info(size: NSSize) -> Retained<NSPrintInfo> {
    // Blattformat, Ausrichtung und Ränder sind bereits in der PDF enthalten.
    // Die gemeinsamen Druckeinstellungen der App bleiben unangetastet.
    let info = NSPrintInfo::new();
    info.setPaperSize(size);
    info.setScalingFactor(1.0);
    info.setLeftMargin(0.0);
    info.setRightMargin(0.0);
    info.setTopMargin(0.0);
    info.setBottomMargin(0.0);
    info
}

fn run_dialog(bytes: Vec<u8>, lang: Language) -> Result<&'static str> {
    let main = MainThreadMarker::new().context("Der Druckdialog braucht den Hauptthread.")?;
    let data = NSData::from_vec(bytes);
    // SAFETY: PDFKit und der modale Druckdialog laufen auf dem Hauptthread.
    // Dokument und Daten bleiben bis zum Ende von runOperation erhalten.
    let document = unsafe { PDFDocument::initWithData(PDFDocument::alloc(), &data) }
        .context("Die PDF-Datei konnte nicht zum Drucken gelesen werden.")?;
    ensure!(
        unsafe { document.pageCount() } > 0,
        "Die PDF-Datei enthält keine Seiten."
    );
    let first = unsafe { document.pageAtIndex(0) }.context("Die erste PDF-Seite fehlt.")?;
    let size = unsafe { first.boundsForBox(PDFDisplayBox::MediaBox) }.size;
    let info = print_info(size);
    let operation = unsafe {
        document.printOperationForPrintInfo_scalingMode_autoRotate(
            Some(&info),
            PDFPrintScalingMode::PageScaleNone,
            false,
            main,
        )
    }
    .context("Der Druckauftrag konnte nicht erstellt werden.")?;
    operation.setJobTitle(Some(&NSString::from_str(lang.t("Etiketten", "Labels"))));
    operation.setShowsPrintPanel(true);
    Ok(if operation.runOperation() {
        "printed"
    } else {
        "cancelled"
    })
}

#[test]
fn print_settings_keep_page_size_and_do_not_add_margins() {
    for (width, height) in [(595.28, 841.89), (1190.55, 841.89), (300.0, 180.0)] {
        let info = print_info(NSSize::new(width, height));
        let size = info.paperSize();
        assert!((size.width - width).abs() < 0.1);
        assert!((size.height - height).abs() < 0.1);
        assert_eq!(info.scalingFactor(), 1.0);
        assert_eq!(
            info.leftMargin() + info.rightMargin() + info.topMargin() + info.bottomMargin(),
            0.0
        );
    }
}
