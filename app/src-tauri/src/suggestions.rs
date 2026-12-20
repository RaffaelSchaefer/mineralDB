use anyhow::Result;
use rusqlite::{named_params, Connection};
use serde::Deserialize;
use std::collections::HashMap;

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum Field {
    Mineral,
    Place,
    Companions,
    Source,
}

#[derive(Default, Deserialize)]
#[serde(default, rename_all = "camelCase")]
pub struct Context {
    pub code_prefix: String,
    pub mineral: String,
    pub place: String,
    pub companions: String,
    pub form: String,
    pub source: String,
    pub kind: String,
    pub year: String,
}

/// Der Editor fragt einmal beim Feldwechsel. Die Texteingabe filtert anschließend lokal.
/// Je Vorschlag zählen die Stufen mit der besten Übereinstimmung. Die vollständigen
/// Listen der Minerale und Fundorte hat der Editor bereits aus den Metadaten.
pub fn suggestions(
    db: &Connection,
    field: Field,
    id: Option<i64>,
    context: Context,
) -> Result<Vec<(String, usize, usize)>> {
    let column = match field {
        Field::Mineral => "mineral",
        Field::Place => "name",
        Field::Companions => "companions",
        Field::Source => "source",
    };
    // Mineral und Fundort sind aussagekräftiger als Jahr und Erwerbsart.
    // Das aktive Feld selbst und unberührte Vorgaben bleiben im Kontext leer.
    let mut stmt = db.prepare(&format!(
        "WITH candidates AS (
        SELECT {column} AS value, (
            2 * (:prefix <> '' AND instr(lower(code), lower(:prefix)) = 1) +
            2 * (:mineral <> '' AND mineral = :mineral COLLATE NOCASE) +
            2 * (:place <> '' AND coalesce(name,'') = :place COLLATE NOCASE) +
            2 * (:companions <> '' AND companions = :companions COLLATE NOCASE) +
            2 * (:form <> '' AND form = :form COLLATE NOCASE) +
            2 * (:source <> '' AND source = :source COLLATE NOCASE) +
                (:kind <> '' AND kind = :kind) +
                (:year <> '' AND year = :year)
        ) AS score
        FROM active_specimen s LEFT JOIN place p ON s.place_id=p.id
        WHERE s.id IS NOT :id AND {column} <> ''
        )
        SELECT value, score, count(*) FROM candidates
        WHERE :include_all OR score > 0
        GROUP BY value, score"
    ))?;
    let mut rows = stmt.query(named_params! {
        ":include_all": matches!(field, Field::Companions | Field::Source),
        ":id": id, ":prefix": context.code_prefix, ":mineral": context.mineral,
        ":place": context.place, ":companions": context.companions, ":form": context.form,
        ":source": context.source, ":kind": context.kind, ":year": context.year,
    })?;
    let mut counts = HashMap::<String, (usize, usize)>::new();
    while let Some(row) = rows.next()? {
        let text = row.get_ref(0)?.as_str()?;
        let matches = row.get::<_, usize>(1)?;
        let count = row.get::<_, usize>(2)?;
        let mut add = |value: &str| {
            let value = value.trim();
            if value.is_empty() {
                return;
            }
            let (best, frequency) = counts.entry(value.to_owned()).or_default();
            if matches > *best {
                *best = matches;
                *frequency = count;
            } else if matches == *best && matches > 0 {
                *frequency += count;
            }
        };
        if matches!(field, Field::Companions) {
            for name in text.split([',', ';']) {
                add(name);
            }
        } else {
            add(text);
        }
    }
    Ok(counts
        .into_iter()
        .map(|(name, (best, n))| (name, best, n))
        .collect())
}
