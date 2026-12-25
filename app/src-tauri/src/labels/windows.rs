// Der Dialog und das Spooling laufen auf dem blockierenden Tauri-Worker.
// Das temporäre PDF muss weder auf die Platte noch an ein Fremdprogramm.
use super::print_size::{raster_size, PageSize};
use anyhow::{ensure, Context, Result};
use crystal_journey::Language;
use std::mem::size_of;
use windows::{
    core::{HSTRING, PCWSTR},
    Data::Pdf::{PdfDocument, PdfPage, PdfPageRenderOptions},
    Graphics::Imaging::BitmapEncoder,
    Storage::Streams::{DataReader, DataWriter, InMemoryRandomAccessStream},
    Win32::{
        Foundation::{GlobalFree, HWND},
        Graphics::Gdi::*,
        Storage::Xps::{AbortDoc, EndDoc, EndPage, StartDocW, StartPage, DOCINFOW},
        System::{
            Memory::{GlobalLock, GlobalSize, GlobalUnlock},
            WinRT::{RoInitialize, RoUninitialize, RO_INIT_MULTITHREADED},
        },
        UI::Controls::Dialogs::*,
    },
};

struct Runtime;

impl Drop for Runtime {
    fn drop(&mut self) {
        unsafe { RoUninitialize() };
    }
}

// PrintDlgW gibt auch nach Abbruch die Verantwortung für beide Handles zurück.
struct Dialog(PRINTDLGW);

impl Drop for Dialog {
    fn drop(&mut self) {
        unsafe {
            let dc = self.0.hDC;
            if !dc.is_invalid() {
                let _ = DeleteDC(dc);
            }
            for handle in [self.0.hDevMode, self.0.hDevNames] {
                if !handle.is_invalid() {
                    let _ = GlobalFree(Some(handle));
                }
            }
        }
    }
}

impl Dialog {
    fn with_mode<T>(&mut self, f: impl FnOnce(&mut DEVMODEW) -> T) -> Option<T> {
        let handle = self.0.hDevMode;
        // Alte Druckertreiber können kürzere Strukturen zurückliefern.
        unsafe {
            if handle.is_invalid() || GlobalSize(handle) < size_of::<DEVMODEW>() {
                return None;
            }
            let mode = GlobalLock(handle).cast::<DEVMODEW>().as_mut()?;
            let result = (usize::from(mode.dmSize) >= size_of::<DEVMODEW>()).then(|| f(mode));
            let _ = GlobalUnlock(handle);
            result
        }
    }

    fn new(owner: HWND, size: PageSize, pages: u32) -> Self {
        let max = u16::try_from(pages).unwrap_or(u16::MAX);
        let mut dialog = Dialog(PRINTDLGW {
            lStructSize: size_of::<PRINTDLGW>() as u32,
            hwndOwner: owner,
            Flags: PD_RETURNDEFAULT,
            ..Default::default()
        });
        if unsafe { PrintDlgW(&mut dialog.0) }.as_bool() {
            dialog.with_mode(|mode| {
                let (w, h) = size.tenths_mm();
                // Papiermaße in Zehntelmillimetern, unabhängig von der Orientierung.
                let paper = unsafe { &mut mode.Anonymous1.Anonymous1 };
                paper.dmScale = 100;
                paper.dmOrientation = if w > h {
                    DMORIENT_LANDSCAPE
                } else {
                    DMORIENT_PORTRAIT
                } as i16;
                mode.dmFields |= DM_SCALE | DM_ORIENTATION;
                let dimensions = (w.min(h), w.max(h));
                if dimensions.1 > i16::MAX as i32 {
                    return;
                }
                mode.dmFields &= !(DM_FORMNAME | DM_PAPERWIDTH | DM_PAPERLENGTH);
                mode.dmFields |= DM_PAPERSIZE;
                paper.dmPaperSize = match dimensions {
                    (2970, 4200) => DMPAPER_A3,
                    (2100, 2970) => DMPAPER_A4,
                    (1480, 2100) => DMPAPER_A5,
                    (1050, 1480) => DMPAPER_A6,
                    (2159, 2794) => DMPAPER_LETTER,
                    (width, height) => {
                        mode.dmFields |= DM_PAPERWIDTH | DM_PAPERLENGTH;
                        paper.dmPaperWidth = width as i16;
                        paper.dmPaperLength = height as i16;
                        0
                    }
                } as i16;
            });
        }
        let d = &mut dialog.0;
        d.Flags = PD_RETURNDC | PD_NOSELECTION | PD_HIDEPRINTTOFILE | PD_USEDEVMODECOPIESANDCOLLATE;
        if pages > u16::MAX as u32 {
            d.Flags |= PD_NOPAGENUMS;
        }
        d.nMinPage = 1;
        d.nFromPage = 1;
        d.nMaxPage = max;
        d.nToPage = max;
        d.nCopies = 1;
        dialog
    }
}

fn document(bytes: &[u8]) -> Result<PdfDocument> {
    let stream = InMemoryRandomAccessStream::new()?;
    let writer = DataWriter::CreateDataWriter(&stream.GetOutputStreamAt(0)?)?;
    writer.WriteBytes(bytes)?;
    ensure!(writer.StoreAsync()?.join()? as usize == bytes.len());
    writer.DetachStream()?;
    Ok(PdfDocument::LoadFromStreamAsync(&stream)?.join()?)
}

fn page_size(page: &PdfPage) -> Result<PageSize> {
    let size = page.Size()?;
    Ok(PageSize {
        width: size.Width.into(),
        height: size.Height.into(),
    })
}

fn render(page: &PdfPage, width: u32, height: u32) -> Result<Vec<u8>> {
    let stream = InMemoryRandomAccessStream::new()?;
    let options = PdfPageRenderOptions::new()?;
    options.SetDestinationWidth(width)?;
    options.SetDestinationHeight(height)?;
    options.SetIsIgnoringHighContrast(true)?;
    options.SetBitmapEncoderId(BitmapEncoder::PngEncoderId()?)?;
    page.RenderWithOptionsToStreamAsync(&stream, &options)?
        .join()?;
    let len = u32::try_from(stream.Size()?)?;
    let reader = DataReader::CreateDataReader(&stream.GetInputStreamAt(0)?)?;
    ensure!(reader.LoadAsync(len)?.join()? == len);
    let mut png = vec![0; len as usize];
    reader.ReadBytes(&mut png)?;
    let bitmap = image::load_from_memory_with_format(&png, image::ImageFormat::Png)?;
    ensure!(bitmap.width() == width && bitmap.height() == height);
    let mut pixels = bitmap.into_rgba8().into_raw();
    for pixel in pixels.as_chunks_mut::<4>().0 {
        pixel.swap(0, 2); // GDI erwartet BGRA.
    }
    Ok(pixels)
}

struct Job(HDC);

impl Drop for Job {
    fn drop(&mut self) {
        if !self.0.is_invalid() {
            unsafe { AbortDoc(self.0) };
        }
    }
}

impl Job {
    fn page(&self, page: &PdfPage, (width, height): (i32, i32)) -> Result<()> {
        let dc = self.0;
        let (w, h) = raster_size(width, height);
        let pixels = render(page, w, h)?;
        let info = BITMAPINFO {
            bmiHeader: BITMAPINFOHEADER {
                biSize: size_of::<BITMAPINFOHEADER>() as u32,
                biWidth: w as i32,
                biHeight: -(h as i32), // obere Zeile zuerst
                biPlanes: 1,
                biBitCount: 32,
                biCompression: BI_RGB.0,
                ..Default::default()
            },
            ..Default::default()
        };
        unsafe {
            ensure!(StartPage(dc) > 0);
            let _ = SetStretchBltMode(dc, COLORONCOLOR);
            // Der DC beginnt an der bedruckbaren Fläche, das PDF an der Papierkante.
            let x = -GetDeviceCaps(Some(dc), PHYSICALOFFSETX);
            let y = -GetDeviceCaps(Some(dc), PHYSICALOFFSETY);
            ensure!(
                StretchDIBits(
                    dc,
                    x,
                    y,
                    width,
                    height,
                    0,
                    0,
                    w as i32,
                    h as i32,
                    Some(pixels.as_ptr().cast()),
                    &info,
                    DIB_RGB_COLORS,
                    SRCCOPY
                ) > 0
            );
            ensure!(EndPage(dc) > 0);
        }
        Ok(())
    }
}

// Nur vor Bestätigung des Druckdialogs darf auf den PDF-Betrachter
// ausgewichen werden. Nach einem Abbruch niemals ein zweites Mal drucken.
pub(super) fn print(owner: HWND, bytes: &[u8], lang: Language) -> Result<Option<&'static str>> {
    if unsafe { RoInitialize(RO_INIT_MULTITHREADED) }.is_err() {
        return Ok(None);
    }
    let _runtime = Runtime;
    let Ok(pdf) = document(bytes) else {
        return Ok(None);
    };
    let pages = pdf.PageCount()?;
    ensure!(pages > 0);
    let size = page_size(&pdf.GetPage(0)?)?;
    let mut dialog = Dialog::new(owner, size, pages);
    if !unsafe { PrintDlgW(&mut dialog.0) }.as_bool() {
        return Ok((unsafe { CommDlgExtendedError() }.0 == 0).then_some("cancelled"));
    }
    let scaled = dialog.with_mode(|mode| {
        mode.dmFields.contains(DM_SCALE) && unsafe { mode.Anonymous1.Anonymous1.dmScale } != 100
    });
    let dc = dialog.0.hDC;
    let caps = |index| unsafe { GetDeviceCaps(Some(dc), index) };
    let target = size.pixels(
        (caps(LOGPIXELSX), caps(LOGPIXELSY)),
        (caps(PHYSICALWIDTH), caps(PHYSICALHEIGHT)),
    );
    let target = target.filter(|_| scaled == Some(false)).context(lang.t(
        "Prüfe Papierformat, Ausrichtung und 100 % Druckgröße im Druckdialog. Der Auftrag wurde nicht gestartet.",
        "Check the paper size, orientation and 100% scale in the print dialog. The job was not started.",
    ))?;
    let range = if dialog.0.Flags.contains(PD_PAGENUMS) {
        u32::from(dialog.0.nFromPage)..=u32::from(dialog.0.nToPage)
    } else {
        1..=pages
    };
    ensure!(!range.is_empty() && *range.start() > 0 && *range.end() <= pages);
    let title = HSTRING::from(lang.t("Etiketten", "Labels"));
    let info = DOCINFOW {
        cbSize: size_of::<DOCINFOW>() as i32,
        lpszDocName: PCWSTR(title.as_ptr()),
        ..Default::default()
    };
    let failed = lang.t(
        "Der Druckauftrag konnte nicht erstellt werden.",
        "Could not create the print job.",
    );
    ensure!(unsafe { StartDocW(dc, &info) } > 0, failed);
    let mut job = Job(dc);
    for number in range {
        let page = pdf.GetPage(number - 1)?;
        ensure!(page_size(&page)?.tenths_mm() == size.tenths_mm(), failed);
        job.page(&page, target).context(failed)?;
        page.Close()?;
    }
    ensure!(unsafe { EndDoc(dc) } > 0, failed);
    job.0 = HDC::default();
    Ok(Some("printed"))
}
