use anyhow::{bail, ensure, Result};
use rusqlite::{params, Connection, OptionalExtension, Transaction};
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use std::{collections::HashMap, path::Path, sync::LazyLock};

pub fn open(path: &Path) -> Result<Connection> {
    let db = Connection::open(path)?;
    db.execute_batch("PRAGMA foreign_keys=ON; PRAGMA trusted_schema=OFF;")?;
    let version: i64 = db.query_row("PRAGMA user_version", [], |row| row.get(0))?;
    match version {
        0 => {
            db.execute_batch("BEGIN IMMEDIATE")?;
            db.execute_batch(include_str!("schema.sql"))?;
            db.execute_batch("COMMIT")?;
        }
        // Version 1 durchsuchte nur Nummer, Mineral und Fundort.
        1 => reindex(&db)?,
        2 => {}
        _ => bail!("Unbekannte Datenbankversion {version}."),
    }
    Ok(db)
}

/// Trennt die Felder im Suchtext. Das Zeichen kommt in keiner Eingabe vor.
const SEPARATOR: &str = "\u{1f}";

/// Suchtext einer Stufe: die Spalten A, B, C, D, E und G der Tabelle in dieser Reihenfolge,
/// also Nummer, Mineral, Paragenese, Fundort, Ausbildung und Erwerb.
fn terms(f: &Fields) -> String {
    // Der Import trennt „Müller 01.2023“ in Quelle und Jahr. Ohne Lücke bleibt „01.2023“ auffindbar.
    let gap = if f.source.ends_with('.') { "" } else { " " };
    let bought = format!("{} {}{gap}{}", f.kind, f.source, f.year);
    [
        &f.code,
        &f.mineral,
        &f.companions,
        &f.place,
        &f.form,
        bought.trim(),
    ]
    .join(SEPARATOR)
    .to_lowercase()
}

/// Baut den Suchindex aus den Stufen neu auf.
pub fn reindex(db: &Connection) -> Result<()> {
    let tx = db.unchecked_transaction()?;
    tx.execute("DELETE FROM search", [])?;
    {
        let mut stmt = tx.prepare(
            "SELECT s.id,code,mineral,companions,coalesce(name,''),form,kind,source,year
            FROM specimen s LEFT JOIN place p ON s.place_id=p.id",
        )?;
        let mut insert = tx.prepare("INSERT INTO search(rowid,terms) VALUES(?,?)")?;
        let mut rows = stmt.query([])?;
        while let Some(r) = rows.next()? {
            let fields = Fields {
                code: r.get(1)?,
                mineral: r.get(2)?,
                companions: r.get(3)?,
                place: r.get(4)?,
                form: r.get(5)?,
                kind: r.get(6)?,
                source: r.get(7)?,
                year: r.get(8)?,
                ..Default::default()
            };
            insert.execute(params![r.get::<_, i64>(0)?, terms(&fields)])?;
        }
    }
    tx.execute_batch("PRAGMA user_version=2")?;
    tx.commit()?;
    Ok(())
}

/// Güte eines Suchworts in einem Feld: 4 ganzes Feld, 3 ganzes Wort, 2 Wortanfang,
/// 1 Wortteil, 0 kein Treffer.
fn quality(field: &str, word: &str) -> u64 {
    let letter = |c: Option<char>| c.is_some_and(char::is_alphanumeric);
    field
        .match_indices(word)
        .map(|(at, _)| {
            let rest = &field[at + word.len()..];
            match (
                letter(field[..at].chars().next_back()),
                letter(rest.chars().next()),
            ) {
                (false, false) if word.len() == field.len() => 4,
                (false, false) => 3,
                (false, true) => 2,
                _ => 1,
            }
        })
        .max()
        .unwrap_or(0)
}

/// Relevanz eines Treffers. Die Felder zählen streng in ihrer Reihenfolge: Erst wenn zwei
/// Stufen in einem Feld gleich gut treffen, entscheidet das nächste.
fn score(terms: &str, words: &[String]) -> u64 {
    terms.split(SEPARATOR).take(6).fold(0, |total, field| {
        // Höchstens 64 Wörter mit Güte 4 bleiben unter den 10 Bit je Feld.
        (total << 10) + words.iter().map(|word| quality(field, word)).sum::<u64>()
    })
}

#[derive(Serialize, Deserialize, Default, Debug)]
pub struct Fields {
    pub code: String,
    pub mineral: String,
    pub place: String,
    pub form: String,
    pub companions: String,
    pub kind: String,
    pub source: String,
    pub year: String,
    pub price: String,
    pub cents: Option<i64>,
    pub currency: String,
}

fn country(place: &str) -> &'static str {
    static COUNTRIES: LazyLock<HashMap<String, String>> =
        LazyLock::new(|| serde_json::from_str(include_str!("countries.json")).unwrap());
    let last = place
        .rsplit(',')
        .map(str::trim)
        .find(|s| !s.is_empty())
        .unwrap_or("");
    COUNTRIES.get(last).map(String::as_str).unwrap_or("")
}

// Compare each numeric part by its significant length, then by digits.
fn sort_key(code: &str) -> String {
    static DIGITS: LazyLock<regex::Regex> = LazyLock::new(|| regex::Regex::new("[0-9]+").unwrap());
    if code.is_empty() {
        return char::MAX.to_string();
    }
    DIGITS
        .replace_all(&code.to_lowercase(), |m: &regex::Captures| {
            let digits = m[0].trim_start_matches('0');
            format!("0{:010}{digits}", digits.len())
        })
        .into_owned()
}

pub fn write(
    tx: &Transaction,
    id: Option<i64>,
    f: &Fields,
    photo_ref: bool,
    original: Option<String>,
) -> Result<i64> {
    let place = if f.place.is_empty() {
        None
    } else {
        tx.prepare_cached(
            "INSERT INTO place(name,country) VALUES(?,?) ON CONFLICT(name) DO NOTHING",
        )?
        .execute(params![f.place, country(&f.place)])?;
        Some(
            tx.prepare_cached("SELECT id FROM place WHERE name=?")?
                .query_row([&f.place], |r| r.get::<_, i64>(0))?,
        )
    };
    let id=tx.prepare_cached("INSERT INTO specimen(id,code,sort_key,mineral,place_id,form,companions,kind,source,year,price,cents,currency,photo_ref,original)
        VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET code=excluded.code,sort_key=excluded.sort_key,mineral=excluded.mineral,
        place_id=excluded.place_id,form=excluded.form,companions=excluded.companions,kind=excluded.kind,source=excluded.source,
        year=excluded.year,price=excluded.price,cents=excluded.cents,currency=excluded.currency RETURNING id")?
        .query_row(params![id,f.code,sort_key(&f.code),f.mineral,place,f.form,f.companions,f.kind,f.source,f.year,f.price,f.cents,f.currency,photo_ref,original],|r|r.get::<_,i64>(0))?;
    tx.prepare_cached("INSERT OR REPLACE INTO search(rowid,terms) VALUES(?,?)")?
        .execute(params![id, terms(f)])?;
    Ok(id)
}

pub fn duplicate(db: &Connection, code: &str, exclude: Option<i64>) -> Result<Option<String>> {
    if code.trim().is_empty() {
        return Ok(None);
    }
    Ok(db.query_row("SELECT mineral,coalesce(name,'') FROM specimen s LEFT JOIN place p ON s.place_id=p.id WHERE code=? AND s.id IS NOT ? LIMIT 1",
        params![code.trim(),exclude],|r|Ok([r.get::<_,String>(0)?,r.get::<_,String>(1)?].join(", "))).optional()?)
}

pub fn save(
    db: &mut Connection,
    id: Option<i64>,
    mut f: Fields,
    confirmed: bool,
    paths: &[String],
) -> Result<i64> {
    let tx = db.transaction()?;
    f.code = f.code.trim().to_owned();
    f.mineral = f.mineral.trim().to_owned();
    f.place = f.place.trim().to_owned();
    ensure!(!f.mineral.is_empty(), "Bitte das Mineral eintragen.");
    ensure!(
        matches!(f.kind.as_str(), "" | "Eigenfund" | "Kauf" | "Tausch"),
        "Ungültige Erwerbsart."
    );
    ensure!(
        f.year.is_empty() || (f.year.len() == 4 && f.year.bytes().all(|c| c.is_ascii_digit())),
        "Bitte das Jahr vierstellig eintragen."
    );
    ensure!(
        f.cents.is_none_or(|x| (0..=9007199254740991).contains(&x)),
        "Ungültiger Wert."
    );
    let changed = if let Some(id) = id {
        let (old, currency): (String, String) =
            tx.query_row("SELECT code,currency FROM specimen WHERE id=?", [id], |r| {
                Ok((r.get(0)?, r.get(1)?))
            })?;
        ensure!(
            currency == f.currency,
            "Die Währung darf nicht geändert werden."
        );
        !old.eq_ignore_ascii_case(&f.code)
    } else {
        ensure!(f.currency == "EUR", "Neue Werte bitte in Euro erfassen.");
        true
    };
    if changed && !confirmed {
        ensure!(
            duplicate(&tx, &f.code, id)?.is_none(),
            "Bitte die doppelte Nummer bestätigen."
        );
    }
    let id = write(&tx, id, &f, false, None)?;
    for path in paths {
        ensure!(Path::new(path).is_file(), "Foto nicht gefunden.");
        tx.execute(
            "INSERT OR IGNORE INTO photo(specimen_id,path) VALUES(?,?)",
            params![id, path],
        )?;
    }
    tx.commit()?;
    Ok(id)
}

#[derive(Deserialize, Default)]
#[serde(default, rename_all = "camelCase")]
pub struct Filter {
    pub q: String,
    pub mineral: String,
    pub country: String,
    pub kind: String,
    pub place: Option<i64>,
    pub photos: bool,
    pub sort: String,
    pub desc: bool,
}

pub fn find(db: &Connection, f: Filter) -> Result<Vec<i64>> {
    let mut clauses = Vec::new();
    let mut args: Vec<String> = Vec::new();
    let words: Vec<String> =
        f.q.to_lowercase()
            .split_whitespace()
            .take(64)
            .map(str::to_owned)
            .collect();
    // Der Index kennt nur Folgen ab drei Zeichen. Kürzere Wörter sucht instr im Suchtext.
    let (long, short): (Vec<_>, Vec<_>) = words.iter().partition(|w| w.chars().count() >= 3);
    if !long.is_empty() {
        clauses.push("search MATCH ?".to_owned());
        args.push(
            long.iter()
                .map(|w| format!("\"{}\"", w.replace('"', "\"\"")))
                .collect::<Vec<_>>()
                .join(" AND "),
        );
    }
    for word in short {
        clauses.push("instr(terms,?)>0".to_owned());
        args.push(word.clone());
    }
    // Die Suche steht vorn, damit SQLite den Index nur einmal befragt.
    let from = if words.is_empty() {
        "specimen s"
    } else {
        "search CROSS JOIN specimen s ON s.id=search.rowid"
    };
    // Nach Relevanz ordnet die Liste nur, solange keine Spalte gewählt ist.
    let ranked = f.sort == "rank" && !words.is_empty();
    let terms = if ranked { "terms" } else { "''" };
    for (field, val) in [
        ("mineral", f.mineral),
        ("country", f.country),
        ("kind", f.kind),
    ] {
        if !val.is_empty() {
            clauses.push(format!("coalesce({field},'')=?"));
            args.push(if val == "__missing" {
                String::new()
            } else {
                val
            });
        }
    }
    if let Some(place) = f.place {
        clauses.push("place_id=?".into());
        args.push(place.to_string());
    }
    if f.photos {
        clauses.push("EXISTS(SELECT 1 FROM photo WHERE specimen_id=s.id)".into());
    }
    let order = match f.sort.as_str() {
        "mineral" => "mineral COLLATE NOCASE",
        "place" => "name COLLATE NOCASE",
        "country" => "country COLLATE NOCASE",
        "kind" => "kind",
        "value" => "CASE WHEN currency='DM' THEN cents/1.95583 ELSE cents END",
        _ => "sort_key",
    };
    let filter = if clauses.is_empty() {
        String::new()
    } else {
        format!("WHERE {}", clauses.join(" AND "))
    };
    let direction = if f.desc { "DESC" } else { "ASC" };
    let sql=format!("SELECT s.id,{terms} FROM {from} LEFT JOIN place p ON s.place_id=p.id {filter} ORDER BY {order} {direction},s.id");
    let mut stmt = db.prepare(&sql)?;
    let mut hits = stmt
        .query_map(rusqlite::params_from_iter(args), |r| {
            Ok((r.get::<_, i64>(0)?, r.get::<_, String>(1)?))
        })?
        .collect::<rusqlite::Result<Vec<_>>>()?;
    if ranked {
        // Stabil: Gleich gute Treffer bleiben in der Reihenfolge des Katalogs.
        hits.sort_by_cached_key(|(_, terms)| std::cmp::Reverse(score(terms, &words)));
    }
    Ok(hits.into_iter().map(|(id, _)| id).collect())
}

pub fn rows(db: &Connection, ids: Vec<i64>) -> Result<Vec<Value>> {
    let mut stmt=db.prepare("SELECT s.id,code,mineral,name,country,kind,source,cents,currency,photo_ref,
        (SELECT min(id) FROM photo WHERE specimen_id=s.id) FROM json_each(?) j JOIN specimen s ON s.id=j.value
        LEFT JOIN place p ON p.id=s.place_id ORDER BY j.key")?;
    let rows=stmt.query_map([serde_json::to_string(&ids)?],|r|{
        let text=|i:usize|r.get::<_,Option<String>>(i).map(Option::unwrap_or_default);
        Ok(json!({"id":r.get::<_,i64>(0)?,"code":text(1)?,"mineral":text(2)?,"place":text(3)?,"country":text(4)?,
        "kind":text(5)?,"source":text(6)?,"cents":r.get::<_,Option<i64>>(7)?,"currency":text(8)?,
        "reference":r.get::<_,bool>(9)?,"photo":r.get::<_,Option<i64>>(10)?}))
    })?.collect::<rusqlite::Result<_>>()?;
    Ok(rows)
}

pub fn detail(db: &Connection, id: i64) -> Result<Value> {
    let mut data=db.query_row("SELECT code,mineral,coalesce(name,''),form,companions,kind,source,year,price,cents,currency,
        coalesce(country,''),place_id,original FROM specimen s LEFT JOIN place p ON s.place_id=p.id WHERE s.id=?",[id],|r|{
        let t=|i:usize|r.get::<_,String>(i);
        Ok(json!({"id":id,"fields":Fields{code:t(0)?,mineral:t(1)?,place:t(2)?,form:t(3)?,companions:t(4)?,kind:t(5)?,source:t(6)?,year:t(7)?,price:t(8)?,cents:r.get(9)?,currency:t(10)?},
            "country":t(11)?,"placeId":r.get::<_,Option<i64>>(12)?,"original":r.get::<_,Option<String>>(13)?}))
    })?;
    if let Some(s) = data["original"].as_str() {
        data["original"] = serde_json::from_str(s)?
    }
    let mut stmt = db.prepare("SELECT id,path FROM photo WHERE specimen_id=? ORDER BY id")?;
    let photos = stmt
        .query_map([id], |r| {
            Ok(json!({"id":r.get::<_,i64>(0)?,"path":r.get::<_,String>(1)?}))
        })?
        .collect::<rusqlite::Result<Vec<_>>>()?;
    data["photos"] = json!(photos);
    Ok(data)
}

pub fn meta(db: &Connection) -> Result<Value> {
    let mut stmt=db.prepare("SELECT p.id,name,country,lat,lon,count(*) n FROM place p JOIN specimen s ON s.place_id=p.id GROUP BY p.id ORDER BY n DESC,name")?;
    let places=stmt.query_map([],|r|Ok(json!({"id":r.get::<_,i64>(0)?,"name":r.get::<_,String>(1)?,"country":r.get::<_,String>(2)?,"lat":r.get::<_,Option<f64>>(3)?,
        "lon":r.get::<_,Option<f64>>(4)?,"count":r.get::<_,i64>(5)?})))?.collect::<rusqlite::Result<Vec<_>>>()?;
    let mut stmt=db.prepare("SELECT mineral,count(*) FROM specimen WHERE mineral<>'' GROUP BY mineral ORDER BY mineral COLLATE NOCASE")?;
    let minerals = stmt
        .query_map([], |r| Ok((r.get::<_, String>(0)?, r.get::<_, i64>(1)?)))?
        .collect::<rusqlite::Result<Vec<_>>>()?;
    let (count,refs,photos):(i64,i64,i64)=db.query_row("SELECT count(*),coalesce(sum(photo_ref),0),(SELECT count(DISTINCT specimen_id) FROM photo) FROM specimen",[],|r|Ok((r.get(0)?,r.get(1)?,r.get(2)?)))?;
    Ok(json!({"places":places,"minerals":minerals,"count":count,"refs":refs,"photos":photos}))
}
