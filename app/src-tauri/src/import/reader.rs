use anyhow::{bail, ensure, Context, Result};
use calamine::{Data, DataRef, Reader, SheetType, Xlsx};
use serde::{Deserialize, Serialize};
use std::io::{Cursor, Read};
use std::path::Path;
use std::sync::Arc;

mod ods;

const LARGE: &str = "Die Tabelle ist zu groß.";
const EXCEL: &str = "Die Excel-Datei konnte nicht gelesen werden.";
const SHEET: &str = "Bitte ein Tabellenblatt auswählen.";
const MAX_BYTES: u64 = 256 * 1024 * 1024;
const MAX_COLUMNS: usize = 16_384;
const MAX_ROWS: usize = 1_048_576;

#[derive(Clone, Debug, Default)]
pub(super) struct Row {
    /// Nummer im Blatt, einschließlich vorangehender Leerzeilen.
    pub number: usize,
    pub cells: Vec<String>,
    /// Spaltenindex und Ziel, getrennt von der sichtbaren Beschriftung.
    pub links: Vec<(usize, String)>,
}

// Auch winzige Dateien können durch Wiederholungen, Zellabstände oder
// gemeinsam genutzte Texte ein Vielfaches ihres Speicherplatzes belegen.
#[derive(Default)]
struct Size {
    cells: usize,
    bytes: usize,
}

impl Size {
    fn add(&mut self, cells: usize, bytes: usize) -> Result<()> {
        self.cells = self.cells.saturating_add(cells);
        self.bytes = self.bytes.saturating_add(bytes);
        ensure!(
            self.cells <= 4_194_304 && self.bytes <= MAX_BYTES as usize,
            LARGE
        );
        Ok(())
    }
}

#[derive(Clone, Debug, Deserialize, Serialize, PartialEq)]
pub struct CsvOptions {
    pub delimiter: char,
    pub encoding: String,
}

type Workbook = Xlsx<Cursor<Vec<u8>>>;
type Sheet = Arc<[Row]>;

enum Input {
    Csv(Vec<u8>, CsvOptions),
    Excel(Box<Workbook>),
    Ods(Vec<Sheet>),
}

/// Nur hier wird der Dateipfad geöffnet. Blattwechsel und CSV-Korrekturen
/// beziehen sich immer auf den bei der Auswahl eingelesenen Stand.
pub(super) struct Source {
    sheets: Vec<String>,
    input: Input,
}

impl Source {
    pub(super) fn open(path: &Path) -> Result<Self> {
        let mut bytes = Vec::new();
        std::fs::File::open(path)
            .and_then(|f| f.take(MAX_BYTES + 1).read_to_end(&mut bytes))
            .context("Die Datei konnte nicht geöffnet werden.")?;
        ensure!(bytes.len() <= MAX_BYTES as usize, LARGE);
        let extension = path.extension().unwrap_or_default().to_ascii_lowercase();
        let (sheets, input) = match extension.to_str() {
            Some("csv") => {
                let options = detect_csv(&bytes);
                (vec!["CSV".into()], Input::Csv(bytes, options))
            }
            Some("xlsx") => {
                let book = Xlsx::new(Cursor::new(bytes)).context(EXCEL)?;
                let sheets = book
                    .sheets_metadata()
                    .iter()
                    .filter(|s| s.typ == SheetType::WorkSheet)
                    .map(|s| s.name.clone())
                    .collect();
                (sheets, Input::Excel(Box::new(book)))
            }
            Some("ods") => {
                let (sheets, rows) =
                    ods::read(&bytes).context("Die ODS-Datei konnte nicht gelesen werden.")?;
                (sheets, Input::Ods(rows))
            }
            _ => bail!("Wähle eine XLSX-, ODS- oder CSV-Datei."),
        };
        ensure!(!sheets.is_empty(), "Die Datei enthält keine Stufen.");
        Ok(Self { sheets, input })
    }

    pub(super) fn sheets(&self) -> &[String] {
        &self.sheets
    }

    pub(super) fn csv(&self) -> Option<CsvOptions> {
        match &self.input {
            Input::Csv(_, options) => Some(options.clone()),
            _ => None,
        }
    }

    pub(super) fn rows(&mut self, sheet: usize, csv: Option<CsvOptions>) -> Result<Sheet> {
        let name = self.sheets.get(sheet).context(SHEET)?;
        Ok(match &mut self.input {
            Input::Csv(bytes, options) => csv_rows(bytes, csv.as_ref().unwrap_or(options))?.into(),
            Input::Excel(book) => excel_rows(book, name)?.into(),
            Input::Ods(sheets) => Arc::clone(&sheets[sheet]),
        })
    }
}

const DELIMITERS: [char; 4] = [';', ',', '\t', '|'];

fn csv_reader(bytes: &[u8], delimiter: char) -> csv::Reader<&[u8]> {
    csv::ReaderBuilder::new()
        .delimiter(delimiter as u8)
        .has_headers(false)
        .flexible(true)
        .from_reader(bytes)
}

fn detect_csv(bytes: &[u8]) -> CsvOptions {
    // Ganze Datensätze vergleichen, damit ein Komma im Betrag oder Text in
    // Anführungszeichen nicht als Spaltentrenner gewinnt.
    let mut best = (0, 0);
    let mut delimiter = ',';
    let sample = &bytes[..bytes.len().min(128 * 1024)];
    for candidate in DELIMITERS {
        let mut counts = std::collections::HashMap::new();
        for record in csv_reader(sample, candidate)
            .byte_records()
            .take(40)
            .flatten()
        {
            let width = record.len();
            if width > 1 {
                let hits = counts.entry(width).or_insert(0);
                *hits += 1;
                if (*hits, width) > best {
                    best = (*hits, width);
                    delimiter = candidate;
                }
            }
        }
    }
    let utf8 = std::str::from_utf8(bytes).is_ok();
    CsvOptions {
        delimiter,
        encoding: if utf8 { "utf-8" } else { "windows-1252" }.into(),
    }
}

fn csv_rows(bytes: &[u8], options: &CsvOptions) -> Result<Vec<Row>> {
    let invalid = "Ungültiges Trennzeichen oder ungültige Zeichenkodierung.";
    ensure!(DELIMITERS.contains(&options.delimiter), invalid);
    let bytes = bytes.strip_prefix(b"\xef\xbb\xbf").unwrap_or(bytes);
    let text = match options.encoding.as_str() {
        "utf-8" => String::from_utf8_lossy(bytes),
        "windows-1252" => {
            encoding_rs::WINDOWS_1252
                .decode_without_bom_handling(bytes)
                .0
        }
        _ => bail!(invalid),
    };
    let mut size = Size::default();
    let mut rows = Vec::new();
    let bytes = text.as_bytes();
    let mut reader = csv_reader(bytes, options.delimiter);
    let mut record = csv::StringRecord::new();
    let (mut previous, mut number) = (0, 1);
    while reader
        .read_record(&mut record)
        .context("Die CSV-Datei konnte nicht gelesen werden.")?
    {
        if record.iter().all(|s| s.trim().is_empty()) {
            continue;
        }
        // csv setzt die Position vor übersprungenen Leerzeilen. CR, LF und
        // CRLF auch innerhalb mehrzeiliger Zellen jeweils nur einmal zählen.
        let mut start = record.position().unwrap().byte() as usize;
        while matches!(bytes.get(start), Some(b'\r' | b'\n')) {
            start += 1;
        }
        for i in previous..start {
            if bytes[i] == b'\n' || (bytes[i] == b'\r' && bytes.get(i + 1) != Some(&b'\n')) {
                number += 1;
            }
        }
        previous = start;
        ensure!(number <= MAX_ROWS && record.len() <= MAX_COLUMNS, LARGE);
        size.add(record.len(), record.as_slice().len())?;
        rows.push(Row {
            number,
            cells: record.iter().map(str::to_owned).collect(),
            links: Vec::new(),
        });
    }
    Ok(rows)
}

fn excel_text(value: &DataRef<'_>) -> String {
    match value {
        DataRef::SharedString(s) => (*s).into(),
        DataRef::String(s) => s.clone(),
        DataRef::DateTime(date) if date.is_datetime() => {
            let (y, m, d, h, min, s, ms) = date.to_ymd_hms_milli();
            let mut value = format!("{y:04}-{m:02}-{d:02}");
            if (h, min, s, ms) != (0, 0, 0, 0) {
                value.push_str(&format!(" {h:02}:{min:02}:{s:02}"));
                if ms > 0 {
                    value.push_str(&format!(".{ms:03}"));
                }
            }
            value
        }
        _ => Data::from(value.clone()).to_string(),
    }
}

fn excel_rows(book: &mut Workbook, name: &str) -> Result<Vec<Row>> {
    // Keine rechteckige Range anlegen: einzelne Zellen weit unten rechts
    // dürfen keine Millionen leerer Zeilen erzeugen.
    let mut cells = book.worksheet_cells_reader(name).context(EXCEL)?;
    let mut rows: Vec<Row> = Vec::new();
    let mut size = Size::default();
    while let Some(cell) = cells.next_cell().context(EXCEL)? {
        let text = excel_text(cell.get_value());
        if text.is_empty() {
            continue;
        }
        let (r, c) = cell.get_position();
        ensure!((r as usize) < MAX_ROWS && (c as usize) < MAX_COLUMNS, LARGE);
        let (number, column) = (r as usize + 1, c as usize);
        if rows.last().is_none_or(|row| row.number != number) {
            ensure!(rows.last().is_none_or(|row| row.number < number), EXCEL);
            rows.push(Row {
                number,
                ..Row::default()
            });
        }
        let row = rows.last_mut().unwrap();
        size.add((column + 1).saturating_sub(row.cells.len()), text.len())?;
        if column >= row.cells.len() {
            row.cells.resize_with(column + 1, String::new);
        }
        row.cells[column] = text;
    }
    drop(cells);
    rows.retain(|row| row.cells.iter().any(|s| !s.trim().is_empty()));
    for link in book.hyperlinks_by_sheet_name(name).context(EXCEL)? {
        let ((r, c), (last, end)) = (link.range.start, link.range.end);
        ensure!(
            c <= end && r <= last && (end as usize) < MAX_COLUMNS && (last as usize) < MAX_ROWS,
            LARGE
        );
        let target = link.target.unwrap_or_default();
        let first = rows.partition_point(|row| row.number <= r as usize);
        for row in rows[first..]
            .iter_mut()
            .take_while(|row| row.number <= last as usize + 1)
        {
            // Ein Link braucht keine Beschriftung. Die Spalte muss trotzdem
            // in der Zuordnung auswählbar sein.
            let width = end as usize + 1;
            let count = width - c as usize;
            size.add(
                width.saturating_sub(row.cells.len()) + count,
                target.len().saturating_mul(count),
            )?;
            if width > row.cells.len() {
                row.cells.resize_with(width, String::new);
            }
            for col in c..=end {
                row.links.push((col as usize, target.clone()));
            }
        }
    }
    Ok(rows)
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::io::Write;

    #[test]
    fn csv_uses_physical_lines_despite_empty_and_multiline_records() -> Result<()> {
        for newline in ["\n", "\r\n", "\r"] {
            let text =
                "\u{feff}\nMineral;Fundort;Wert\n\nQuarz;\"Grube;\nTal\";3,50\nBaryt;Wald;4,25"
                    .replace('\n', newline);
            let options = detect_csv(text.as_bytes());
            assert_eq!(options.delimiter, ';');
            assert_eq!(options.encoding, "utf-8");
            let rows = csv_rows(text.as_bytes(), &options)?;
            assert_eq!(rows.iter().map(|r| r.number).collect::<Vec<_>>(), [2, 4, 6]);
            assert_eq!(rows[0].cells[0], "Mineral");
            assert_eq!(rows[1].cells[1], format!("Grube;{newline}Tal"));
            assert_eq!(rows[1].cells[2], "3,50");
        }
        Ok(())
    }

    #[test]
    fn excel_keeps_sparse_coordinates_and_link_targets_after_deletion() -> Result<()> {
        let dir = tempfile::tempdir()?;
        let path = dir.path().join("Test.XLSX");
        let mut book = rust_xlsxwriter::Workbook::new();
        book.add_worksheet().set_name("Leer")?;
        book.add_worksheet()
            .set_name("Liste")?
            .write_string(1, 1, "Mineral")?
            .write_string(999_999, 1, "Pyrit")?
            .write_url_with_text(999_999, 3, "file:///Probe.jpg", "Bild")?
            .write_url(999_999, 5, "file:///Probe2.jpg")?
            .clear_cell(999_999, 5);
        book.save(&path)?;
        let mut source = Source::open(&path)?;
        std::fs::remove_file(path)?;
        assert_eq!(source.sheets(), ["Leer", "Liste"]);
        assert!(source.rows(0, None)?.is_empty());
        let rows = source.rows(1, None)?;
        assert_eq!(rows.len(), 2);
        assert_eq!(rows[0].number, 2);
        assert_eq!(rows[1].number, 1_000_000);
        assert_eq!(rows[1].cells, ["", "Pyrit", "", "Bild", "", ""]);
        assert_eq!(
            rows[1].links,
            [(3, "Probe.jpg".into()), (5, "Probe2.jpg".into())]
        );
        Ok(())
    }

    fn ods_bytes(rows: &str) -> Result<Vec<u8>> {
        let mut zip = zip::ZipWriter::new(Cursor::new(Vec::new()));
        zip.start_file("content.xml", zip::write::SimpleFileOptions::default())?;
        write!(zip, "<table:table>{rows}</table:table>")?;
        Ok(zip.finish()?.into_inner())
    }

    #[test]
    fn ods_keeps_physical_rows_and_unlabelled_links() -> Result<()> {
        let bytes = ods_bytes(
            r#"
          <table:table-row table:number-rows-repeated="50000"/>
          <table:table-row table:number-rows-repeated="2">
            <table:table-cell office:string-value="Baryt"/>
            <table:table-cell table:number-columns-repeated="4"/>
            <table:table-cell><text:p><text:a xlink:href="../Test.jpg"/></text:p></table:table-cell>
            <table:table-cell table:number-columns-repeated="16000"/>
          </table:table-row>"#,
        )?;
        let (_, sheets) = ods::read(&bytes)?;
        let rows = &sheets[0];
        assert_eq!(rows.len(), 2);
        assert_eq!((rows[0].number, rows[1].number), (50_001, 50_002));
        assert_eq!(rows[1].cells, ["Baryt", "", "", "", "", ""]);
        assert_eq!(rows[1].links, [(5, "../Test.jpg".into())]);
        Ok(())
    }

    #[test]
    fn ods_rejects_excessive_repetitions_before_allocating_rows() -> Result<()> {
        let bytes = ods_bytes(
            r#"
          <table:table-row table:number-rows-repeated="1000000">
            <table:table-cell table:number-columns-repeated="16384"><text:p>Q</text:p></table:table-cell>
          </table:table-row>"#,
        )?;
        assert_eq!(ods::read(&bytes).unwrap_err().to_string(), LARGE);
        Ok(())
    }
}
