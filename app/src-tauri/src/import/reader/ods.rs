use super::{Row, Sheet, Size, LARGE, MAX_BYTES, MAX_COLUMNS, MAX_ROWS};
use anyhow::{bail, ensure, Context, Result};
use quick_xml::escape::resolve_xml_entity;
use quick_xml::events::{BytesStart, Event};
use quick_xml::{Reader, XmlVersion};
use std::io::{Cursor, Read};

fn repeated(element: &BytesStart, attribute: &str) -> Result<usize> {
    let count = match element.try_get_attribute(attribute)? {
        Some(a) => a.value.parse()?,
        None => 1,
    };
    ensure!(count > 0, LARGE);
    Ok(count)
}

pub(super) fn read(bytes: &[u8]) -> Result<(Vec<String>, Vec<Sheet>)> {
    let mut archive = zip::ZipArchive::new(Cursor::new(bytes))?;
    let mut content = Vec::new();
    archive
        .by_name("content.xml")?
        .take(MAX_BYTES + 1)
        .read_to_end(&mut content)?;
    ensure!(content.len() <= MAX_BYTES as usize, LARGE);
    let mut reader = Reader::from_reader(content.as_slice());
    reader.config_mut().expand_empty_elements = true;
    let (mut names, mut sheets) = (Vec::new(), Vec::new());
    let mut size = Size::default();
    loop {
        match reader.read_event()? {
            Event::Start(e) if e.name().0 == "table:table" => {
                let name = match e.try_get_attribute("table:name")? {
                    Some(a) => a.normalized_value(XmlVersion::Implicit1_0)?.into_owned(),
                    None => (names.len() + 1).to_string(),
                };
                names.push(name);
                sheets.push(sheet(&mut reader, &mut size)?.into());
            }
            Event::Eof => return Ok((names, sheets)),
            _ => {}
        }
    }
}

fn sheet(reader: &mut Reader<&[u8]>, size: &mut Size) -> Result<Vec<Row>> {
    let mut rows = Vec::new();
    let mut number = 1;
    let mut row = Row::default();
    let (mut column, mut repeats) = (0usize, 1);
    loop {
        match reader.read_event()? {
            Event::Start(e) => match e.name().0 {
                "table:table-row" => {
                    row = Row {
                        number,
                        ..Row::default()
                    };
                    column = 0;
                    repeats = repeated(&e, "table:number-rows-repeated")?;
                    ensure!(
                        repeats <= MAX_ROWS && number <= MAX_ROWS + 1 - repeats,
                        LARGE
                    );
                }
                "table:table-cell" | "table:covered-table-cell" => {
                    let count = repeated(&e, "table:number-columns-repeated")?;
                    let end = column.checked_add(count).context(LARGE)?;
                    let (text, targets) = cell(reader, &e)?;
                    // Füllung bis zum Blattrand nicht materialisieren.
                    if !text.is_empty() || !targets.is_empty() {
                        ensure!(end <= MAX_COLUMNS, LARGE);
                        let bytes = text.len() + targets.iter().map(String::len).sum::<usize>();
                        size.add(
                            (end - row.cells.len())
                                .saturating_add(targets.len().saturating_mul(count))
                                .saturating_mul(repeats),
                            bytes.saturating_mul(count).saturating_mul(repeats),
                        )?;
                        row.cells.resize_with(column, String::new);
                        row.cells.resize(end, text);
                        for col in column..end {
                            row.links.extend(targets.iter().map(|t| (col, t.clone())));
                        }
                    }
                    column = end;
                }
                "table:shapes" | "table:table" => {
                    reader.read_to_end(e.name())?;
                }
                _ => {}
            },
            Event::End(e) if e.name().0 == "table:table-row" => {
                if row.cells.iter().any(|s| !s.trim().is_empty()) {
                    for i in 1..repeats {
                        rows.push(row.clone());
                        row.number = number + i;
                    }
                    rows.push(std::mem::take(&mut row));
                }
                number += repeats;
            }
            Event::End(e) if e.name().0 == "table:table" => return Ok(rows),
            Event::Eof => bail!("table:table"),
            _ => {}
        }
    }
}

/// Der angezeigte Text kann vom unformatierten Wert abweichen. Hyperlinks
/// behalten ihr Ziel auch bei einer Beschriftung wie „Foto“.
fn cell(reader: &mut Reader<&[u8]>, start: &BytesStart) -> Result<(String, Vec<String>)> {
    let (mut text, mut links) = (String::new(), Vec::new());
    let (mut paragraphs, mut in_paragraph) = (0, false);
    loop {
        match reader.read_event()? {
            Event::Start(e) => match e.name().0 {
                "office:annotation" | "table:table" => {
                    reader.read_to_end(e.name())?;
                }
                "text:p" => {
                    if paragraphs > 0 {
                        text.push('\n');
                    }
                    paragraphs += 1;
                    in_paragraph = true;
                }
                "text:a" => {
                    if let Some(href) = e.try_get_attribute("xlink:href")? {
                        links.push(href.normalized_value(XmlVersion::Implicit1_0)?.into_owned());
                    }
                }
                "text:s" => {
                    let spaces = repeated(&e, "text:c")?;
                    ensure!(text.len().saturating_add(spaces) <= 1_048_576, LARGE);
                    text.extend(std::iter::repeat_n(' ', spaces));
                }
                "text:tab" => text.push('\t'),
                "text:line-break" => text.push('\n'),
                _ => {}
            },
            Event::Text(t) if in_paragraph => text.push_str(&t),
            Event::CData(t) if in_paragraph => text.push_str(&t),
            Event::GeneralRef(entity) if in_paragraph => match entity.resolve_char_ref()? {
                Some(c) => text.push(c),
                None => text.push_str(resolve_xml_entity(&entity).context("XML")?),
            },
            Event::End(e) if e.name().0 == "text:p" => in_paragraph = false,
            Event::End(e) if e.name() == start.name() => break,
            Event::Eof => bail!("table:table-cell"),
            _ => {}
        }
    }
    if paragraphs == 0 {
        for attr in start.attributes() {
            let attr = attr?;
            if matches!(
                attr.key.0,
                "office:value"
                    | "office:date-value"
                    | "office:time-value"
                    | "office:string-value"
                    | "office:boolean-value"
            ) {
                text = attr.normalized_value(XmlVersion::Implicit1_0)?.into_owned();
                break;
            }
        }
    }
    Ok((text, links))
}
