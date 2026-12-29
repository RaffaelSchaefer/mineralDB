mod custom_search;
use crate::Language;
use anyhow::{bail, ensure, Context, Result};
pub(crate) use custom_search::index_custom;
use rusqlite::{
    functions::FunctionFlags, params, Connection, OpenFlags, OptionalExtension, Transaction,
};
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use std::{
    collections::{BTreeMap, HashMap},
    path::{Path, PathBuf},
    sync::LazyLock,
};

pub(crate) const SCHEMA_VERSION: i64 = 10;

pub fn open(path: &Path) -> Result<Connection> {
    let db = Connection::open(path)?;
    db.execute_batch("PRAGMA foreign_keys=ON; PRAGMA trusted_schema=OFF;")?;
    migrate(&db, Some(path))?;
    prepare(&db)?;
    Ok(db)
}

/// Für Abfragen neben der laufenden App. Legt keine Datenbank an, ändert kein Schema und leert
/// keinen Papierkorb. Ausgeblendete Fotos bleiben hier immer unsichtbar.
pub fn open_read_only(path: &Path) -> Result<Connection> {
    let db = Connection::open_with_flags(path, OpenFlags::SQLITE_OPEN_READ_ONLY)?;
    let version: i64 = db.query_row("PRAGMA user_version", [], |row| row.get(0))?;
    ensure!(
        version == SCHEMA_VERSION,
        "Datenbankversion {version} statt {SCHEMA_VERSION}."
    );
    db.execute_batch("PRAGMA trusted_schema=OFF;")?;
    prepare(&db)?;
    // Erst nach den temporären Ansichten, sonst scheitern auch sie.
    db.execute_batch("PRAGMA query_only=ON;")?;
    Ok(db)
}

/// Funktionen und Ansichten für alle Abfragen. Sie gehören zur Verbindung, nicht zur Datei.
fn prepare(db: &Connection) -> Result<()> {
    // SQLite lower() kennt nur ASCII. Auch Feldfilter sollen z. B. „HÄMATIT“ finden.
    db.create_scalar_function(
        "lower_unicode",
        1,
        FunctionFlags::SQLITE_UTF8 | FunctionFlags::SQLITE_DETERMINISTIC,
        |ctx| Ok(ctx.get_raw(0).as_str()?.to_lowercase()),
    )?;
    crate::countries::register(db)?;
    db.execute_batch(
        "CREATE TEMP TABLE photo_preferences(show_hidden INTEGER NOT NULL);
         INSERT INTO photo_preferences VALUES(0);
         CREATE TEMP VIEW visible_photo AS SELECT * FROM active_photo
         WHERE hidden=0 OR (SELECT show_hidden FROM photo_preferences);",
    )?;
    Ok(())
}

/// Eine gemeinsame Reihenfolge für Upgrades und das exakte Vergleichsschema
/// einer Sicherung. Version 1 und 2 unterscheiden sich nur im Inhalt des Suchindex.
fn apply_schema(db: &Connection, from: i64, to: i64) -> Result<()> {
    if from == 0 {
        db.execute_batch(include_str!("schema.sql"))?;
    }
    for (version, sql) in [
        (3, include_str!("trash.sql")),
        (4, include_str!("photo_settings.sql")),
        (5, include_str!("atlas.sql")),
        (6, include_str!("locations.sql")),
        (7, include_str!("label_data.sql")),
        (8, include_str!("custom_fields.sql")),
        (9, include_str!("specimen_ids.sql")),
        (10, include_str!("mineral_edits.sql")),
    ] {
        if from < version && version <= to {
            db.execute_batch(sql)?;
        }
    }
    Ok(())
}

pub(crate) fn schema_matches(db: &Connection, version: i64) -> Result<bool> {
    fn definitions(db: &Connection) -> rusqlite::Result<Vec<(String, String)>> {
        let mut stmt =
            db.prepare("SELECT name,sql FROM sqlite_schema WHERE sql IS NOT NULL ORDER BY name")?;
        let rows = stmt.query_map([], |r| Ok((r.get(0)?, r.get(1)?)))?;
        rows.collect()
    }
    let expected = Connection::open_in_memory()?;
    apply_schema(&expected, 0, version)?;
    Ok(definitions(db)? == definitions(&expected)?)
}

pub(crate) fn migrate(db: &Connection, live_path: Option<&Path>) -> Result<()> {
    let version: i64 = db.query_row("PRAGMA user_version", [], |row| row.get(0))?;
    ensure!(
        (0..=SCHEMA_VERSION).contains(&version),
        "Unbekannte Datenbankversion {version}."
    );
    if version < SCHEMA_VERSION {
        // DROP TABLE in Version 9 darf keine verknüpften Fotos, Etiketten oder
        // Feldwerte löschen. SQLite akzeptiert den Schalter nur außerhalb der Transaktion.
        if version < 9 {
            db.execute_batch("PRAGMA foreign_keys=OFF")?;
        }
        let migration = (|| -> Result<()> {
            let tx = db.unchecked_transaction()?;
            // Ab der ersten Leseabfrage beziehen sich Sicherung und Migration
            // auf denselben Stand, auch wenn eine zweite Instanz gestartet wird.
            ensure!(
                tx.query_row("PRAGMA user_version", [], |r| r.get::<_, i64>(0))? == version
                    && (version != 0 || !tx.prepare("SELECT 1 FROM sqlite_schema")?.exists([])?),
                "Die Sammlung konnte nicht aktualisiert werden."
            );
            // Nur eine neue Datenbank und die temporäre Restore-Kopie ausnehmen.
            if let Some(path) = live_path.filter(|_| version > 0) {
                let backup = path.with_file_name(format!(
                    "Vor-Migration-v{version}-{}.sqlite",
                    crate::files::stamp()
                ));
                crate::files::backup(&tx, &backup).context(
                    "Die Sammlung konnte vor der Aktualisierung nicht gesichert werden.",
                )?;
            }
            if version == 1 {
                reindex_in(&tx)?;
            }
            apply_schema(&tx, version, SCHEMA_VERSION)?;
            ensure!(
                tx.query_row("PRAGMA user_version", [], |r| r.get::<_, i64>(0))? == SCHEMA_VERSION
                    && (version == 0 || schema_matches(&tx, SCHEMA_VERSION)?)
                    && tx.query_row("PRAGMA integrity_check", [], |r| r.get::<_, String>(0))?
                        == "ok",
                "Die Sammlung konnte nicht aktualisiert werden."
            );
            ensure!(
                !tx.prepare("PRAGMA foreign_key_check")?.exists([])?,
                "Die Sammlung enthält ungültige Verweise."
            );
            tx.commit()?;
            Ok(())
        })();
        if version < 9 {
            db.execute_batch("PRAGMA foreign_keys=ON")?;
        }
        migration?;
    }
    crate::trash::purge_expired(db)?;
    Ok(())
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
    reindex_in(&tx)?;
    tx.commit()?;
    Ok(())
}

fn reindex_in(tx: &Transaction) -> Result<()> {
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
    // Nur die Migration von Version 1 ändert den Schemastand.
    let version: i64 = tx.query_row("PRAGMA user_version", [], |r| r.get(0))?;
    if version == 1 {
        tx.execute_batch("PRAGMA user_version=2")?;
    } else if version >= 8 {
        custom_search::rebuild_custom_index(tx)?;
    }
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

#[derive(Serialize, Deserialize, Default, Debug, Clone)]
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
    Ok(db
        .query_row(
            "SELECT coalesce(nullif(mineral,''),'Ohne Namen') || coalesce(', ' || name,'')
             FROM active_specimen s LEFT JOIN place p ON s.place_id=p.id
             WHERE code=? AND s.id IS NOT ? LIMIT 1",
            params![code.trim(), exclude],
            |r| r.get(0),
        )
        .optional()?)
}

/// Regeln des Editors. Sie gelten auch für Vorschläge eines KI-Assistenten.
pub(crate) fn check(f: &Fields, lang: Language) -> Result<()> {
    ensure!(
        !f.mineral.trim().is_empty(),
        lang.t("Bitte das Mineral eintragen.", "Enter the mineral name.")
    );
    ensure!(
        matches!(f.kind.as_str(), "" | "Eigenfund" | "Kauf" | "Tausch"),
        lang.t("Ungültige Erwerbsart.", "Invalid acquisition type.")
    );
    ensure!(
        f.year.is_empty() || (f.year.len() == 4 && f.year.bytes().all(|c| c.is_ascii_digit())),
        lang.t(
            "Bitte das Jahr vierstellig eintragen.",
            "Enter a four-digit year."
        )
    );
    ensure!(
        f.cents.is_none_or(|x| (0..=9007199254740991).contains(&x)),
        lang.t("Ungültiger Wert.", "Invalid value.")
    );
    Ok(())
}

pub fn save(
    db: &mut Connection,
    id: Option<i64>,
    f: Fields,
    confirmed: bool,
    paths: &[String],
) -> Result<i64> {
    save_with(db, id, f, confirmed, paths, |_, _| Ok(()))
}

/// Etikett und eigene Werte auf Wunsch in derselben Transaktion speichern.
pub(crate) fn save_with(
    db: &mut Connection,
    id: Option<i64>,
    f: Fields,
    confirmed: bool,
    paths: &[String],
    save_related: impl FnOnce(&Transaction, i64) -> Result<()>,
) -> Result<i64> {
    let tx = db.transaction()?;
    let id = save_in(&tx, id, f, confirmed)?;
    save_related(&tx, id)?;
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

/// Auch die Konfliktprüfung für KI-Vorschläge muss in derselben Transaktion liegen.
pub(crate) fn save_in(
    tx: &Transaction,
    id: Option<i64>,
    mut f: Fields,
    confirmed: bool,
) -> Result<i64> {
    f.code = f.code.trim().to_owned();
    f.mineral = f.mineral.trim().to_owned();
    f.place = f.place.trim().to_owned();
    check(&f, Language::De)?;
    let changed = if let Some(id) = id {
        let (old, currency): (String, String) = tx.query_row(
            "SELECT code,currency FROM active_specimen WHERE id=?",
            [id],
            |r| Ok((r.get(0)?, r.get(1)?)),
        )?;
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
            duplicate(tx, &f.code, id)?.is_none(),
            "Bitte die doppelte Nummer bestätigen."
        );
    }
    write(tx, id, &f, false, None)
}

#[derive(Clone, Copy, Deserialize, Eq, Ord, PartialEq, PartialOrd)]
#[serde(rename_all = "camelCase")]
pub enum FilterField {
    Text,
    Mineral,
    Companions,
    Form,
    Country,
    Kind,
    Place,
    #[serde(untagged)]
    Custom(#[serde(deserialize_with = "custom_id")] i64),
}

fn field_id(key: &str) -> Option<i64> {
    key.strip_prefix("custom:")?
        .parse()
        .ok()
        .filter(|id| *id > 0)
}

fn custom_id<'de, D: serde::Deserializer<'de>>(d: D) -> Result<i64, D::Error> {
    field_id(&String::deserialize(d)?).ok_or_else(|| serde::de::Error::custom("Ungültige Feld-ID."))
}

// Die langen Freitexte erst beim Öffnen des jeweiligen Filters laden.
pub fn filter_values(db: &Connection, field: FilterField, term: &str) -> Result<Vec<String>> {
    let column = match field {
        FilterField::Custom(id) => return custom_search::suggestions(db, id, term),
        FilterField::Companions => "companions",
        FilterField::Form => "form",
        _ => bail!("Unbekanntes Textfeld."),
    };
    let mut stmt = db.prepare(&format!(
        "SELECT {column} FROM active_specimen
         WHERE trim({column}) <> '' AND (?1 = '' OR instr(lower_unicode({column}), ?1) > 0)
         GROUP BY {column} ORDER BY count(*) DESC, {column} COLLATE NOCASE LIMIT 40"
    ))?;
    let values = stmt.query_map([term.trim().to_lowercase()], |row| row.get(0))?;
    Ok(values.collect::<rusqlite::Result<_>>()?)
}

#[derive(Deserialize)]
pub struct Rule {
    pub field: FilterField,
    pub value: String,
    #[serde(default)]
    pub exclude: bool,
}

#[derive(Deserialize, Default)]
#[serde(default, rename_all = "camelCase")]
pub struct Filter {
    /// Einzelne Wörter oder ganze Wortgruppen, die alle vorkommen müssen.
    pub required: Vec<String>,
    pub rules: Vec<Rule>,
    // Einfache Abfragen aus früheren Aufrufern.
    pub q: String,
    pub mineral: String,
    pub country: String,
    pub kind: String,
    pub place: Option<i64>,
    pub photos: bool,
    pub sort: String,
    pub desc: bool,
    /// Teil des Fundortnamens.
    #[serde(skip)]
    pub place_name: String,
    /// Wörter aus `q` dürfen nicht nur im Erwerb vorkommen, sonst verriete ihn der Treffer.
    /// `q` kennt keine Ausschlüsse. Ausgeschlossener Text aus `rules` bliebe ungeprüft.
    #[serde(skip)]
    pub hide_acquisition: bool,
    /// Für KI-Assistenten nur mit eigener Freigabe, unabhängig vom Erwerb.
    #[serde(skip)]
    pub hide_custom: bool,
}

/// Pro Feld und Wert entscheidet das letzte Vorzeichen. Bei „enthält“
/// werden verschiedene Schreibweisen desselben Worts zusammengefasst.
fn groups(f: &Filter) -> BTreeMap<(FilterField, bool), Vec<String>> {
    use FilterField::*;
    let mut signs = BTreeMap::new();
    for (field, value) in [
        (Mineral, &f.mineral),
        (Country, &f.country),
        (Kind, &f.kind),
    ] {
        if !value.is_empty() {
            let value = if value == "__missing" {
                String::new()
            } else {
                value.clone()
            };
            signs.insert((field, value), false);
        }
    }
    if let Some(place) = f.place {
        signs.insert((Place, place.to_string()), false);
    }
    for rule in &f.rules {
        let value = if matches!(rule.field, Text | Companions | Form | Custom(_)) {
            if rule.field == Text && rule.value.trim().is_empty() {
                continue;
            }
            rule.value.trim().to_lowercase()
        } else {
            rule.value.clone()
        };
        signs.insert((rule.field, value), rule.exclude);
    }
    let mut groups = BTreeMap::new();
    for ((field, value), exclude) in signs {
        groups
            .entry((field, exclude))
            .or_insert_with(Vec::new)
            .push(value);
    }
    groups
}

#[derive(PartialEq)]
enum TextMatch {
    All,
    Any,
    None,
}

fn text_clause(
    words: &[String],
    mode: TextMatch,
    args: &mut Vec<String>,
    custom: bool,
) -> Result<String> {
    ensure!(
        words
            .iter()
            .all(|w| !w.contains('\0') && !w.contains(SEPARATOR)),
        "Ungültiges Steuerzeichen im Suchtext."
    );
    if custom {
        return Ok(custom_search::combined_clause(words, mode, args));
    }
    let op = if mode == TextMatch::All {
        " AND "
    } else {
        " OR "
    };
    let mut parts = Vec::new();
    let (long, short): (Vec<_>, Vec<_>) = words.iter().partition(|w| w.chars().count() >= 3);
    if !long.is_empty() {
        // SQLite erlaubt MATCH weder unter NOT noch neben instr in einem OR.
        // Die Unterabfrage liefert in diesen Fällen einmalig die passenden IDs.
        parts.push(
            if mode == TextMatch::None || (mode == TextMatch::Any && !short.is_empty()) {
                "s.id IN (SELECT rowid FROM search WHERE search MATCH ?)"
            } else {
                "search MATCH ?"
            },
        );
        args.push(
            long.iter()
                .map(|w| format!("\"{}\"", w.replace('"', "\"\"")))
                .collect::<Vec<_>>()
                .join(op),
        );
    }
    for word in short {
        parts.push("instr(terms,?)>0");
        args.push(word.clone());
    }
    let prefix = if mode == TextMatch::None { "NOT " } else { "" };
    Ok(format!("{prefix}({})", parts.join(op)))
}

pub fn find(db: &Connection, f: Filter) -> Result<Vec<i64>> {
    let mut clauses = Vec::new();
    let mut args = Vec::new();
    let mut words: Vec<String> =
        f.q.split_whitespace()
            .take(64)
            .chain(f.required.iter().map(|word| word.trim()))
            .filter(|word| !word.is_empty())
            .map(str::to_lowercase)
            .collect();
    words.sort_unstable();
    words.dedup();
    let mut groups = groups(&f);
    let include = groups
        .remove(&(FilterField::Text, false))
        .unwrap_or_default();
    let exclude = groups
        .remove(&(FilterField::Text, true))
        .unwrap_or_default();
    ensure!(
        words.len() + include.len() + exclude.len() <= 64,
        "Bitte höchstens 64 Volltextbegriffe verwenden."
    );
    let custom = !f.hide_custom
        && !(words.is_empty() && include.is_empty() && exclude.is_empty())
        && db
            .prepare_cached("SELECT 1 FROM custom_value LIMIT 1")?
            .exists([])?;
    if !words.is_empty() {
        clauses.push(text_clause(&words, TextMatch::All, &mut args, custom)?);
    }
    if !include.is_empty() {
        clauses.push(text_clause(&include, TextMatch::Any, &mut args, custom)?);
        words.extend(include);
        words.sort_unstable();
        words.dedup();
    }
    if !exclude.is_empty() {
        clauses.push(text_clause(&exclude, TextMatch::None, &mut args, custom)?);
    }
    if !f.place_name.is_empty() {
        clauses.push("instr(lower_unicode(coalesce(p.name,'')), ?) > 0".into());
        args.push(f.place_name.to_lowercase());
    }
    // Die Suche steht vorn, damit SQLite den Index nur einmal befragt.
    let from = if custom {
        "active_specimen s"
    } else if !words.is_empty() || exclude.iter().any(|w| w.chars().count() < 3) {
        "search CROSS JOIN active_specimen s ON s.id=search.rowid"
    } else {
        "active_specimen s"
    };
    // Nach Relevanz ordnet die Liste nur, solange keine Spalte gewählt ist.
    let ranked = f.sort == "rank" && !words.is_empty();
    let hide_acquisition = f.hide_acquisition && !words.is_empty();
    let terms = if custom && (ranked || hide_acquisition) {
        "(SELECT terms FROM search WHERE rowid=s.id),
         (SELECT terms FROM custom_search WHERE rowid=s.id)"
    } else if ranked || hide_acquisition {
        "terms,NULL"
    } else {
        "'',NULL"
    };
    for ((field, exclude), values) in groups {
        // Fehlende Zuordnungen bleiben bei Ausschlüssen erhalten, außer wenn
        // ausdrücklich der leere Wert ("Ohne Angabe") ausgeschlossen wird.
        let column = match field {
            FilterField::Custom(id) => {
                ensure!(!f.hide_custom, "Unbekanntes Textfeld.");
                clauses.push(custom_search::field_clause(
                    db, id, values, exclude, &mut args,
                )?);
                continue;
            }
            FilterField::Text => unreachable!(),
            FilterField::Mineral => "s.mineral",
            FilterField::Companions => "s.companions",
            FilterField::Form => "s.form",
            FilterField::Country => "coalesce(p.country,'')",
            FilterField::Kind => "s.kind",
            // Bei der Auswahl auf der Karte den Index by_place weiter nutzen.
            FilterField::Place if !exclude && !values.iter().any(String::is_empty) => "s.place_id",
            FilterField::Place => "coalesce(cast(s.place_id AS TEXT),'')",
        };
        if matches!(field, FilterField::Companions | FilterField::Form) {
            let mut parts = Vec::new();
            for value in values {
                if value.is_empty() {
                    parts.push(format!("trim({column}) = ''"));
                } else {
                    parts.push(format!("instr(lower_unicode({column}), ?) > 0"));
                    args.push(value);
                }
            }
            let prefix = if exclude { "NOT " } else { "" };
            clauses.push(format!("{prefix}({})", parts.join(" OR ")));
            continue;
        }
        let op = if exclude { "NOT IN" } else { "IN" };
        clauses.push(format!("{column} {op} (SELECT value FROM json_each(?))"));
        args.push(serde_json::to_string(&values)?);
    }
    // Nur die Galerie schränkt die Treffer ein. Die Fotospalte sortiert
    // alle Stufen, auch solche ohne sichtbares Foto oder mit bloßem ODS-Verweis.
    const HAS_PHOTO: &str = "EXISTS(SELECT 1 FROM visible_photo WHERE specimen_id=s.id)";
    if f.photos {
        clauses.push(HAS_PHOTO.into());
    }
    let sort_id = field_id(&f.sort).filter(|_| !f.hide_custom);
    let order = if let Some(id) = sort_id {
        args.push(id.to_string());
        "(SELECT CASE WHEN f.kind='number' THEN CAST(v.value AS REAL) ELSE lower_unicode(v.value) END
              FROM custom_value v JOIN custom_field f ON f.id=v.field_id WHERE v.specimen_id=s.id AND v.field_id=?)"
    } else {
        match f.sort.as_str() {
            "photo" => HAS_PHOTO,
            "mineral" => "mineral COLLATE NOCASE",
            "companions" => "companions COLLATE NOCASE",
            "form" => "form COLLATE NOCASE",
            "place" => "name COLLATE NOCASE",
            "country" => "country COLLATE NOCASE",
            "kind" => "kind",
            "value" => "CASE WHEN currency='DM' THEN cents/1.95583 ELSE cents END",
            _ => "sort_key",
        }
    };
    let filter = if clauses.is_empty() {
        String::new()
    } else {
        format!("WHERE {}", clauses.join(" AND "))
    };
    let direction = if f.desc { "DESC" } else { "ASC" };
    let nulls = if sort_id.is_some() { "NULLS LAST" } else { "" };
    let tie_breaker = if f.sort == "photo" || sort_id.is_some() {
        "s.sort_key,s.id"
    } else {
        "s.id"
    };
    let (favorite, priority) = if f.photos {
        (
            "EXISTS(SELECT 1 FROM visible_photo WHERE specimen_id=s.id AND favorite)",
            "starred DESC,",
        )
    } else {
        ("0", "")
    };
    let sql = format!(
        "SELECT s.id,{terms},{favorite} AS starred FROM {from} LEFT JOIN resolved_place p ON s.place_id=p.id
         {filter} ORDER BY {priority}{order} {direction} {nulls},{tie_breaker}"
    );
    let mut stmt = db.prepare(&sql)?;
    let mut hits = stmt
        .query_map(rusqlite::params_from_iter(args), |r| {
            let mut terms: String = r.get(1)?;
            if hide_acquisition {
                // Erst das sechste Feld mitsamt eventuellen weiteren Trennzeichen entfernen.
                // Der separate Index für eigene Werte ist davon unabhängig.
                let acquisition = terms.match_indices(SEPARATOR).nth(4);
                terms.truncate(acquisition.map_or(0, |(at, _)| at + SEPARATOR.len()));
            }
            if let Some(extra) = r.get::<_, Option<String>>(2)? {
                terms.push_str(SEPARATOR);
                terms.push_str(&extra);
            }
            Ok((r.get::<_, i64>(0)?, terms, r.get::<_, bool>(3)?))
        })?
        .collect::<rusqlite::Result<Vec<_>>>()?;
    if hide_acquisition {
        hits.retain(|(_, terms, _)| words.iter().all(|word| terms.contains(word.as_str())));
    }
    if ranked {
        // Stabil: Gleich gute Treffer bleiben in der Reihenfolge des Katalogs.
        hits.sort_by_cached_key(|(_, terms, starred)| {
            let extra = if custom {
                terms
                    .split(SEPARATOR)
                    .skip(6)
                    .map(|field| words.iter().map(|word| quality(field, word)).sum::<u64>())
                    .max()
                    .unwrap_or_default()
            } else {
                0
            };
            std::cmp::Reverse((*starred, score(terms, &words), extra))
        });
    }
    Ok(hits.into_iter().map(|(id, ..)| id).collect())
}

pub fn rows(db: &Connection, ids: Vec<i64>) -> Result<Vec<Value>> {
    rows_with_custom(db, ids, true)
}

pub(crate) fn rows_with_custom(
    db: &Connection,
    ids: Vec<i64>,
    include_custom: bool,
) -> Result<Vec<Value>> {
    let mut stmt=db.prepare("SELECT s.id,code,mineral,name,country,kind,source,cents,currency,photo_ref,
        companions,form,place_id,year,
        cover.id,cover.favorite,cover.hidden FROM json_each(?) j JOIN active_specimen s ON s.id=j.value
        LEFT JOIN resolved_place p ON p.id=s.place_id
        LEFT JOIN photo cover ON cover.id=(SELECT id FROM visible_photo WHERE specimen_id=s.id ORDER BY favorite DESC,id LIMIT 1)
        ORDER BY j.key")?;
    let rows=stmt.query_map([serde_json::to_string(&ids)?],|r|{
        let text=|i:usize|r.get::<_,Option<String>>(i).map(Option::unwrap_or_default);
        let id = r.get::<_,i64>(0)?;
        let custom = include_custom.then(|| crate::custom_fields::values(db,id)).transpose()?;
        Ok(json!({"id":id,"customValues":custom,
        "code":text(1)?,"mineral":text(2)?,"place":text(3)?,"country":text(4)?,
        "kind":text(5)?,"source":text(6)?,"cents":r.get::<_,Option<i64>>(7)?,"currency":text(8)?,
        "reference":r.get::<_,bool>(9)?,"companions":text(10)?,"form":text(11)?,
        "placeId":r.get::<_,Option<i64>>(12)?,"year":text(13)?,"photo":r.get::<_,Option<i64>>(14)?,"favorite":r.get::<_,Option<bool>>(15)?.unwrap_or(false),"hidden":r.get::<_,Option<bool>>(16)?.unwrap_or(false)}))
    })?.collect::<rusqlite::Result<_>>()?;
    Ok(rows)
}

pub fn detail(db: &Connection, id: i64) -> Result<Value> {
    let mut data = standard_detail(db, id)?;
    data["customValues"] = json!(crate::custom_fields::values(db, id)?);
    Ok(data)
}

/// Für Stufenvorschläge und Anfragen ohne separate Freigabe keine eigenen Werte laden.
pub(crate) fn standard_detail(db: &Connection, id: i64) -> Result<Value> {
    let mut data=db.query_row("SELECT code,mineral,coalesce(name,''),form,companions,kind,source,year,price,cents,currency,
        coalesce(country,''),place_id,original,photo_ref FROM active_specimen s LEFT JOIN resolved_place p ON s.place_id=p.id WHERE s.id=?",[id],|r|{
        let t=|i:usize|r.get::<_,String>(i);
        Ok(json!({"id":id,"fields":Fields{code:t(0)?,mineral:t(1)?,place:t(2)?,form:t(3)?,companions:t(4)?,kind:t(5)?,source:t(6)?,year:t(7)?,price:t(8)?,cents:r.get(9)?,currency:t(10)?},
            "country":t(11)?,"placeId":r.get::<_,Option<i64>>(12)?,"original":r.get::<_,Option<String>>(13)?,
            "reference":r.get::<_,bool>(14)?}))
    })?;
    if let Some(s) = data["original"].as_str() {
        data["original"] = serde_json::from_str(s)?
    }
    let mut stmt = db.prepare("SELECT id,path,favorite,hidden FROM visible_photo WHERE specimen_id=? ORDER BY favorite DESC,id")?;
    let photos = stmt
        .query_map([id], |r| {
            Ok(json!({"id":r.get::<_,i64>(0)?,"path":r.get::<_,String>(1)?,"favorite":r.get::<_,bool>(2)?,"hidden":r.get::<_,bool>(3)?}))
        })?
        .collect::<rusqlite::Result<Vec<_>>>()?;
    data["photos"] = json!(photos);
    data["label"] = crate::label_data::detail(db, id)?;
    Ok(data)
}

pub fn photo_path(db: &Connection, id: i64) -> Result<PathBuf> {
    let path: String = db.query_row("SELECT path FROM visible_photo WHERE id=?", [id], |r| {
        r.get(0)
    })?;
    Ok(path.into())
}

pub fn meta(db: &Connection) -> Result<Value> {
    // Ab 20 positiven Werten erst beim Zehnfachen des 95. Perzentils warnen.
    // Einzelne Ausreißer sollen die Schwelle nicht selbst bestimmen.
    let value_limit: Option<f64> = db
        .query_row(
            "WITH prices AS (
            SELECT CASE WHEN currency='DM' THEN cents/1.95583 ELSE cents END AS euro
            FROM active_specimen WHERE cents>0
        )
        SELECT 10.0 * euro FROM prices WHERE (SELECT count(*) FROM prices) >= 20
        ORDER BY euro DESC LIMIT 1 OFFSET (SELECT count(*)/20 FROM prices)",
            [],
            |r| r.get(0),
        )
        .optional()?;
    let mut stmt = db.prepare(
        "SELECT p.id,p.name,p.country,p.lat,p.lon,count(*) n,m.source,m.kind
         FROM resolved_place p JOIN active_specimen s ON s.place_id=p.id
         LEFT JOIN location_match m ON m.place_id=p.id
         GROUP BY p.id ORDER BY n DESC,p.name",
    )?;
    let places = stmt
        .query_map([], |r| {
            let mut place = json!({
                "id": r.get::<_, i64>(0)?,
                "name": r.get::<_, String>(1)?,
                "country": r.get::<_, String>(2)?,
                "lat": r.get::<_, Option<f64>>(3)?,
                "lon": r.get::<_, Option<f64>>(4)?,
                "count": r.get::<_, i64>(5)?
            });
            if let Some(source) = r.get::<_, Option<String>>(6)? {
                place["locationSource"] = json!(source);
                place["locationKind"] = json!(r.get::<_, String>(7)?);
            }
            Ok(place)
        })?
        .collect::<rusqlite::Result<Vec<_>>>()?;
    let undo_locations: i64 = db.query_row(
        "SELECT count(*) FROM location_match WHERE undoable=1",
        [],
        |r| r.get(0),
    )?;
    let mut stmt=db.prepare("SELECT mineral,count(*) FROM active_specimen WHERE mineral<>'' GROUP BY mineral ORDER BY mineral COLLATE NOCASE")?;
    let minerals = stmt
        .query_map([], |r| Ok((r.get::<_, String>(0)?, r.get::<_, i64>(1)?)))?
        .collect::<rusqlite::Result<Vec<_>>>()?;
    let (count,refs,photos):(i64,i64,i64)=db.query_row("SELECT count(*),coalesce(sum(photo_ref),0),(SELECT count(DISTINCT specimen_id) FROM visible_photo) FROM active_specimen",[],|r|Ok((r.get(0)?,r.get(1)?,r.get(2)?)))?;
    let show_hidden: bool = db.query_row("SELECT show_hidden FROM photo_preferences", [], |r| {
        r.get(0)
    })?;
    let trashed: i64 = db.query_row("SELECT count(*) FROM trash", [], |r| r.get(0))?;
    Ok(
        json!({"customFields":crate::custom_fields::fields(db)?, "showHidden":show_hidden,"trashed":trashed,"places":places,"undoLocations":undo_locations,"minerals":minerals,"count":count,"refs":refs,"photos":photos,"valueLimit":value_limit}),
    )
}

#[test]
fn upgrade_requires_a_writable_backup_destination() -> Result<()> {
    let dir = tempfile::tempdir()?;
    let db = Connection::open_in_memory()?;
    apply_schema(&db, 0, 9)?;
    let unavailable = dir.path().join("missing").join("Mineralien.sqlite");
    assert!(migrate(&db, Some(&unavailable))
        .unwrap_err()
        .to_string()
        .contains("gesichert"));
    assert_eq!(
        db.query_row("PRAGMA user_version", [], |r| r.get::<_, i64>(0))?,
        9
    );
    assert!(!db.table_exists(None, "mineral_edit")?);
    Ok(())
}
