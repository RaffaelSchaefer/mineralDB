//! Daten für den Etikettendruck. Druckereinstellungen bleiben gerätebezogen.
use anyhow::{ensure, Result};
use rusqlite::{params, Connection, OptionalExtension};
use serde::Deserialize;
use serde_json::{json, Value};

#[derive(Deserialize, Clone, Copy)]
pub struct Size {
    width: f64,
    height: f64,
}

impl Size {
    fn check(self) -> Result<()> {
        ensure!(
            [self.width, self.height]
                .iter()
                .all(|n| *n > 0. && *n <= 5080.),
            "Ungültige Etikettengröße."
        );
        Ok(())
    }
}

#[derive(Deserialize)]
pub struct Label {
    size: Option<Size>,
    provenance: String,
    #[serde(default)]
    enqueue: bool,
}

impl Label {
    pub fn save(&self, db: &Connection, id: i64) -> Result<()> {
        if let Some(size) = self.size {
            size.check()?;
        }
        let text = self.provenance.trim();
        ensure!(
            text.chars().count() <= 500 && !text.chars().any(char::is_control),
            "Ungültiger Vorbesitz."
        );
        if self.size.is_none() && text.is_empty() {
            db.execute("DELETE FROM specimen_label WHERE specimen_id=?", [id])?;
        } else {
            db.execute(
                "INSERT INTO specimen_label(specimen_id,width,height,provenance) VALUES(?,?,?,?)
                 ON CONFLICT(specimen_id) DO UPDATE SET width=excluded.width,
                 height=excluded.height, provenance=excluded.provenance",
                params![
                    id,
                    self.size.map(|s| s.width),
                    self.size.map(|s| s.height),
                    text
                ],
            )?;
        }
        if self.enqueue {
            db.execute(
                "INSERT OR IGNORE INTO label_queue(specimen_id) VALUES(?)",
                [id],
            )?;
        }
        Ok(())
    }
}

fn size(row: &rusqlite::Row, col: usize) -> rusqlite::Result<Value> {
    Ok(match row.get::<_, Option<f64>>(col)? {
        Some(width) => json!({"width":width,"height":row.get::<_,f64>(col+1)?}),
        None => Value::Null,
    })
}

pub fn detail(db: &Connection, id: i64) -> Result<Value> {
    Ok(db
        .query_row(
            "SELECT width,height,provenance FROM specimen_label WHERE specimen_id=?",
            [id],
            |r| Ok(json!({"size":size(r,0)?, "provenance":r.get::<_,String>(2)?})),
        )
        .optional()?
        .unwrap_or(Value::Null))
}

pub fn queue(db: &Connection) -> Result<Value> {
    let mut statement = db.prepare(
        "SELECT q.specimen_id,l.width,l.height,s.code,s.mineral FROM label_queue q
         JOIN active_specimen s ON s.id=q.specimen_id
         LEFT JOIN specimen_label l ON l.specimen_id=q.specimen_id ORDER BY q.position",
    )?;
    let entries = statement
        .query_map([], |r| {
            Ok(json!({
                "id": r.get::<_,i64>(0)?,
                "size": size(r,1)?,
                "code": r.get::<_,String>(3)?,
                "mineral": r.get::<_,String>(4)?
            }))
        })?
        .collect::<rusqlite::Result<Vec<_>>>()?;
    Ok(Value::Array(entries))
}

pub fn change_queue(db: &mut Connection, ids: &[i64], remove: bool) -> Result<usize> {
    let tx = db.transaction()?;
    let ids = serde_json::to_string(ids)?;
    let changed = if remove {
        tx.execute(
            "DELETE FROM label_queue WHERE specimen_id IN (SELECT value FROM json_each(?))",
            [ids],
        )?
    } else {
        check_active(&tx, &ids)?;
        tx.execute(
            "INSERT OR IGNORE INTO label_queue(specimen_id) SELECT value FROM json_each(?) ORDER BY key",
            [ids],
        )?
    };
    tx.commit()?;
    Ok(changed)
}

fn check_active(db: &Connection, ids: &str) -> Result<()> {
    ensure!(
        !db.prepare(
            "SELECT 1 FROM json_each(?) j LEFT JOIN active_specimen s ON s.id=j.value WHERE s.id IS NULL"
        )?.exists([ids])?,
        "Diese Stufe ist nicht mehr in der Sammlung."
    );
    Ok(())
}

pub fn assign(db: &mut Connection, ids: &[i64], value: Option<Size>) -> Result<()> {
    let tx = db.transaction()?;
    let ids = serde_json::to_string(ids)?;
    check_active(&tx, &ids)?;
    if let Some(value) = value {
        value.check()?;
        tx.execute(
            "INSERT INTO specimen_label(specimen_id,width,height)
             SELECT value,?,? FROM json_each(?) WHERE true
             ON CONFLICT(specimen_id) DO UPDATE SET width=excluded.width,height=excluded.height",
            params![value.width, value.height, ids],
        )?;
    } else {
        tx.execute(
            "UPDATE specimen_label SET width=NULL,height=NULL WHERE specimen_id IN (SELECT value FROM json_each(?))",
            [&ids],
        )?;
        tx.execute(
            "DELETE FROM specimen_label WHERE width IS NULL AND provenance=''
             AND specimen_id IN (SELECT value FROM json_each(?))",
            [ids],
        )?;
    }
    tx.commit()?;
    Ok(())
}

// Keine Preise, Erwerbsart, Bezugsquelle, Originaldaten oder Fotopfade an die Druckansicht geben.
pub fn rows(db: &Connection, ids: &[i64]) -> Result<Value> {
    // Auch MCP-Vorschauen und Druckvorschläge verwenden diesen eingeschränkten Weg.
    rows_with_fields(db, ids, &[])
}

// Nur der lokale Editor und seine Ausgabe fordern eigene Felder explizit an.
// Die Spaltenauswahl in der Sammlung hat keinen Einfluss auf das Etikett.
pub(crate) fn rows_with_fields(db: &Connection, ids: &[i64], field_ids: &[i64]) -> Result<Value> {
    let fields = serde_json::to_string(field_ids)?;
    let mut custom = if field_ids.is_empty() {
        None
    } else {
        Some(db.prepare_cached(
            "SELECT field_id, value FROM custom_value
             WHERE specimen_id=? AND field_id IN (SELECT value FROM json_each(?))",
        )?)
    };
    let mut stmt = db.prepare(
        "SELECT s.id,code,mineral,coalesce(name,''),coalesce(country,''),form,companions,year,
            coalesce(l.provenance,'')
         FROM json_each(?) j JOIN active_specimen s ON s.id=j.value
         LEFT JOIN resolved_place p ON s.place_id=p.id
         LEFT JOIN specimen_label l ON l.specimen_id=s.id ORDER BY j.key",
    )?;
    let rows = stmt
        .query_map([serde_json::to_string(ids)?], |r| {
            let text = |i| r.get::<_, String>(i);
            let id = r.get::<_, i64>(0)?;
            let mut row = json!({
                "id": id,
                "code": text(1)?,
                "mineral": text(2)?,
                "place": text(3)?,
                "country": text(4)?,
                "form": text(5)?,
                "companions": text(6)?,
                "year": text(7)?,
                "provenance": text(8)?,
            });
            if let Some(stmt) = &mut custom {
                let values = stmt.query_map(params![id, fields], |r| {
                    Ok((r.get::<_, i64>(0)?.to_string(), Value::String(r.get(1)?)))
                })?;
                row["customValues"] = Value::Object(values.collect::<rusqlite::Result<_>>()?);
            }
            Ok(row)
        })?
        .collect::<rusqlite::Result<Vec<_>>>()?;
    Ok(Value::Array(rows))
}

pub fn library(db: &Connection) -> Result<Value> {
    let stored: Option<String> = db
        .query_row("SELECT document FROM label_library WHERE id=1", [], |r| {
            r.get(0)
        })
        .optional()?;
    Ok(match stored {
        Some(data) => serde_json::from_str(&data)?,
        None => Value::Null,
    })
}

pub fn store_library(db: &Connection, document: Value, migrate: bool) -> Result<bool> {
    ensure!(
        document["version"] == 1
            && document["templates"].is_array()
            && document["favorite"].is_string(),
        "Ungültige Designbibliothek."
    );
    Ok(db.execute(
        "INSERT INTO label_library(id, document) VALUES(1,?)
         ON CONFLICT(id) DO UPDATE SET document=excluded.document WHERE NOT ?",
        params![document.to_string(), migrate],
    )? == 1)
}
