//! Getrennter Suchindex für eigene Werte. Der MCP-Server bezieht ihn nur mit
//! der Freigabe für eigene Felder in die Suche ein.
use super::{TextMatch, SEPARATOR};
use anyhow::Result;
use rusqlite::{params, Connection, Transaction};

pub(crate) fn index_custom(tx: &Transaction, id: i64) -> Result<()> {
    let mut stmt = tx.prepare_cached(
        "SELECT f.kind, f.unit, v.value FROM custom_value v
         JOIN custom_field f ON f.id=v.field_id WHERE v.specimen_id=?",
    )?;
    let mut rows = stmt.query([id])?;
    let mut parts = Vec::new();
    while let Some(row) = rows.next()? {
        let value: String = row.get(2)?;
        // Sowohl die gespeicherte Schreibweise als auch die Anzeige in DE/EN finden.
        match row.get_ref(0)?.as_str()? {
            "number" => {
                let unit: String = row.get(1)?;
                let decimal = value.contains('.');
                let text = if unit.is_empty() {
                    value
                } else {
                    format!("{value} {unit}")
                };
                if decimal {
                    parts.push(text.replacen('.', ",", 1));
                }
                parts.push(text);
            }
            "date" => {
                let mut date = value.split('-');
                if let (Some(y), Some(m), Some(d)) = (date.next(), date.next(), date.next()) {
                    parts.push(format!("{d}.{m}.{y}"));
                    parts.push(format!("{m}/{d}/{y}"));
                }
                parts.push(value);
            }
            _ => parts.push(value),
        }
    }
    if parts.is_empty() {
        tx.prepare_cached("DELETE FROM custom_search WHERE rowid=?")?
            .execute([id])?;
    } else {
        tx.prepare_cached("INSERT OR REPLACE INTO custom_search(rowid,terms) VALUES(?,?)")?
            .execute(params![id, parts.join(SEPARATOR).to_lowercase()])?;
    }
    Ok(())
}

pub(super) fn rebuild_custom_index(tx: &Transaction) -> Result<()> {
    tx.execute("DELETE FROM custom_search", [])?;
    let mut stmt = tx.prepare("SELECT DISTINCT specimen_id FROM custom_value")?;
    for id in stmt.query_map([], |r| r.get(0))? {
        index_custom(tx, id?)?;
    }
    Ok(())
}

// Ein Suchwort kann im Mineral stehen, das nächste z. B. in der Beschreibung.
// Phrasen müssen vollständig im selben Feld vorkommen. Wie beim Standardindex
// sind weniger als drei Zeichen zu kurz für die Trigrammsuche.
pub(super) fn combined_clause(words: &[String], mode: TextMatch, args: &mut Vec<String>) -> String {
    let mut clauses = Vec::new();
    for word in words {
        let (standard, custom, arg) = if word.chars().count() >= 3 {
            (
                "search MATCH ?",
                "custom_search MATCH ?",
                format!("\"{}\"", word.replace('"', "\"\"")),
            )
        } else {
            ("instr(terms,?)>0", "instr(terms,?)>0", word.clone())
        };
        clauses.push(format!(
            "s.id IN (SELECT rowid FROM search WHERE {standard}
              UNION ALL SELECT rowid FROM custom_search WHERE {custom})"
        ));
        args.push(arg.clone());
        args.push(arg);
    }
    let op = if mode == TextMatch::All {
        " AND "
    } else {
        " OR "
    };
    let prefix = if mode == TextMatch::None { "NOT " } else { "" };
    format!("{prefix}({})", clauses.join(op))
}

pub(super) fn field_clause(
    db: &Connection,
    id: i64,
    mut values: Vec<String>,
    exclude: bool,
    args: &mut Vec<String>,
) -> Result<String> {
    let kind: String = db.query_row("SELECT kind FROM custom_field WHERE id=?", [id], |r| {
        r.get(0)
    })?;
    let missing = values.iter().any(String::is_empty);
    values.retain(|v| !v.is_empty());
    let mut clauses = Vec::new();
    if missing {
        clauses.push("s.id NOT IN (SELECT specimen_id FROM custom_value WHERE field_id=?)".into());
        args.push(id.to_string());
    }
    if !values.is_empty() {
        let predicate = match kind.as_str() {
            "text" | "multiline" => "EXISTS (SELECT 1 FROM json_each(?) j WHERE instr(lower_unicode(v.value), j.value)>0)",
            _ => "v.value IN (SELECT value FROM json_each(?))",
        };
        if kind == "number" {
            for value in &mut values {
                if let Some(number) = crate::custom_fields::decimal(value) {
                    *value = number;
                }
            }
        }
        clauses.push(format!(
            "s.id IN (SELECT specimen_id FROM custom_value v WHERE field_id=? AND {predicate})"
        ));
        args.push(id.to_string());
        args.push(serde_json::to_string(&values)?);
    }
    let prefix = if exclude { "NOT " } else { "" };
    Ok(format!("{prefix}({})", clauses.join(" OR ")))
}

pub(super) fn suggestions(db: &Connection, id: i64, term: &str) -> Result<Vec<String>> {
    let mut stmt = db.prepare(
        "SELECT v.value FROM custom_value v JOIN active_specimen s ON s.id=v.specimen_id
         JOIN custom_field f ON f.id=v.field_id
         WHERE v.field_id=?1 AND (?2='' OR instr(lower_unicode(v.value),
             CASE WHEN f.kind='number' THEN replace(?2,',','.') ELSE ?2 END)>0)
         GROUP BY v.value ORDER BY count(*) DESC, v.value COLLATE NOCASE LIMIT 40",
    )?;
    let rows = stmt.query_map(params![id, term.trim().to_lowercase()], |r| r.get(0))?;
    Ok(rows.collect::<rusqlite::Result<_>>()?)
}
