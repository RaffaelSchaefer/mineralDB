use anyhow::{ensure, Result};
use rusqlite::Connection;
use serde::Serialize;

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Entry {
    id: i64,
    code: String,
    mineral: String,
    place: String,
    deleted_at: i64,
    expires_at: i64,
}

pub fn move_to_trash(db: &Connection, id: i64) -> Result<()> {
    // „floor“ begrenzt z. B. den 30. November + 3 Monate auf den letzten Februartag.
    ensure!(
        db.execute(
            "INSERT INTO trash(specimen_id, deleted_at, expires_at)
             SELECT id, unixepoch(), unixepoch('now', 'localtime', '+3 months', 'floor', 'utc')
             FROM active_specimen WHERE id=?",
            [id],
        )? == 1,
        "Diese Stufe ist nicht mehr in der Sammlung."
    );
    Ok(())
}

pub fn recover(db: &Connection, id: i64) -> Result<()> {
    ensure!(
        db.execute(
            "DELETE FROM trash WHERE specimen_id=? AND expires_at>unixepoch()",
            [id]
        )? == 1,
        "Diese Stufe ist nicht mehr im Papierkorb."
    );
    Ok(())
}

pub fn list(db: &Connection) -> Result<Vec<Entry>> {
    let mut stmt = db.prepare(
        "SELECT s.id, code, mineral, coalesce(name,''), deleted_at, expires_at
         FROM trash t JOIN specimen s ON t.specimen_id=s.id
         LEFT JOIN place p ON p.id=s.place_id
         ORDER BY deleted_at DESC, s.id DESC",
    )?;
    let rows = stmt.query_map([], |r| {
        Ok(Entry {
            id: r.get(0)?,
            code: r.get(1)?,
            mineral: r.get(2)?,
            place: r.get(3)?,
            deleted_at: r.get(4)?,
            expires_at: r.get(5)?,
        })
    })?;
    Ok(rows.collect::<rusqlite::Result<_>>()?)
}

/// Nur Datenbankeinträge entfernen. Eine Fotodatei kann mehreren Stufen gehören.
pub fn purge_expired(db: &Connection) -> Result<usize> {
    let tx = db.unchecked_transaction()?;
    let now: i64 = tx.query_row("SELECT unixepoch()", [], |r| r.get(0))?;
    let expired = "SELECT specimen_id FROM trash WHERE expires_at<=?";
    if !tx.prepare(expired)?.exists([now])? {
        return Ok(0);
    }
    tx.execute(
        &format!("DELETE FROM photo WHERE specimen_id IN ({expired})"),
        [now],
    )?;
    tx.execute(
        &format!("DELETE FROM search WHERE rowid IN ({expired})"),
        [now],
    )?;
    tx.execute(
        &format!("DELETE FROM custom_search WHERE rowid IN ({expired})"),
        [now],
    )?;
    // ON DELETE CASCADE löscht die zugehörigen Papierkorbeinträge mit.
    let count = tx.execute(
        &format!("DELETE FROM specimen WHERE id IN ({expired})"),
        [now],
    )?;
    tx.commit()?;
    Ok(count)
}
