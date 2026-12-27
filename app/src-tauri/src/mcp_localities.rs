//! Ein Fundort ist ein gemeinsames Ziel, unabhängig von der Zuordnung einzelner Stufen.
//! Die Karte schätzt für manche Namen eine Lage. Hier zählen nur gespeicherte Paare.
use crate::{
    atlas, locations,
    mcp::{page, without_null},
};
use anyhow::{anyhow, ensure, Context, Result};
use rmcp::schemars::{self, JsonSchema};
use rusqlite::{params, Connection, OptionalExtension, Row};
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use sha2::{Digest, Sha256};

#[derive(Deserialize, Default, JsonSchema)]
#[serde(rename_all = "snake_case")]
#[schemars(inline)]
enum Filter {
    #[default]
    Any,
    Missing,
    Present,
}

#[derive(Deserialize, JsonSchema)]
#[serde(deny_unknown_fields)]
pub(crate) struct Search {
    /// Part of the locality name, ignoring case.
    #[serde(default)]
    query: String,
    /// "missing" finds localities without saved coordinates, "present" those with a saved pair.
    #[serde(default)]
    coordinates: Filter,
    /// Localities per call, 25 by default and 100 at most.
    #[serde(default = "page")]
    limit: usize,
    /// Localities to skip for the next page.
    #[serde(default)]
    offset: usize,
}

#[derive(Deserialize, JsonSchema)]
#[serde(deny_unknown_fields)]
pub(crate) struct LocalityId {
    /// Locality id from search_localities or locality_id from a specimen.
    pub id: i64,
}

#[derive(Serialize, Deserialize, Clone, Copy, PartialEq, JsonSchema)]
#[serde(deny_unknown_fields)]
#[schemars(inline)]
struct Coordinates {
    /// Latitude in decimal degrees, -90 to 90.
    #[schemars(range(min = -90, max = 90))]
    lat: f64,
    /// Longitude in decimal degrees, -180 to 180.
    #[schemars(range(min = -180, max = 180))]
    lon: f64,
}

#[derive(Serialize, Deserialize, Clone, PartialEq)]
#[serde(deny_unknown_fields)]
struct Source {
    url: String,
    kind: String,
    undoable: bool,
}

#[derive(Serialize, Deserialize, Clone)]
#[serde(deny_unknown_fields)]
pub(crate) struct Locality {
    id: i64,
    name: String,
    country: String,
    specimens: i64,
    coordinates: Option<Coordinates>,
    position_source: Option<Source>,
    mineralienatlas_url: Option<String>,
}

const SELECT: &str = "SELECT p.id,p.name,p.country,
    (SELECT count(*) FROM active_specimen WHERE place_id=p.id),
    p.lat,p.lon,p.atlas_url,m.source,m.kind,m.undoable
    FROM resolved_place p LEFT JOIN location_match m ON m.place_id=p.id";
const ACTIVE: &str = "EXISTS (SELECT 1 FROM active_specimen WHERE place_id=p.id)";

fn locality(row: &Row) -> rusqlite::Result<Locality> {
    let lat: Option<f64> = row.get(4)?;
    let lon: Option<f64> = row.get(5)?;
    let coordinates = lat.zip(lon).map(|(lat, lon)| Coordinates { lat, lon });
    // Auch nach einer Wiederherstellung keine lokalen Pfade als Quellen weitergeben.
    let position_source = match row.get::<_, Option<String>>(7)? {
        Some(url) if coordinates.is_some() && locations::check_source(&url).is_ok() => {
            Some(Source {
                url,
                kind: row.get(8)?,
                undoable: row.get(9)?,
            })
        }
        _ => None,
    };
    Ok(Locality {
        id: row.get(0)?,
        name: row.get(1)?,
        country: row.get(2)?,
        specimens: row.get(3)?,
        coordinates,
        position_source,
        mineralienatlas_url: row
            .get::<_, Option<String>>(6)?
            .filter(|s| atlas::checked(s).is_ok()),
    })
}

pub(crate) fn get(db: &Connection, id: i64) -> Result<Locality> {
    db.query_row(
        &format!("{SELECT} WHERE p.id=? AND {ACTIVE}"),
        [id],
        locality,
    )
    .optional()?
    .context("No active locality with this id.")
}

impl Search {
    pub fn find(self, db: &mut Connection) -> Result<Value> {
        let present = match self.coordinates {
            Filter::Any => None,
            Filter::Missing => Some(false),
            Filter::Present => Some(true),
        };
        let query = self.query.trim().to_lowercase();
        let filter = format!(
            "WHERE {ACTIVE} AND (?1='' OR instr(lower_unicode(p.name),?1)>0)
            AND (?2 IS NULL OR (p.lat IS NOT NULL AND p.lon IS NOT NULL)=?2)"
        );
        // Auch jenseits der letzten Seite die Trefferzahl desselben Lesestands liefern.
        let tx = db.transaction()?;
        let total: i64 = tx.query_row(
            &format!("SELECT count(*) FROM resolved_place p {filter}"),
            params![query, present],
            |r| r.get(0),
        )?;
        let localities = tx
            .prepare(&format!(
                "{SELECT} {filter} ORDER BY p.name COLLATE NOCASE,p.id LIMIT ?3 OFFSET ?4"
            ))?
            .query_map(
                params![query, present, self.limit.clamp(1, 100), self.offset],
                locality,
            )?
            .collect::<rusqlite::Result<Vec<_>>>()?;
        tx.commit()?;
        Ok(json!({"total":total,"offset":self.offset,"localities":localities}))
    }
}

#[derive(Serialize, Deserialize, JsonSchema)]
#[serde(deny_unknown_fields)]
#[schemars(transform = without_null)]
pub(crate) struct Change {
    /// Locality id, never a specimen id.
    id: i64,
    /// Exact current name from get_locality. This is a safeguard, not a rename.
    expected_name: String,
    /// New saved position. Supply both decimal degrees from the user or a verified site-specific source.
    coordinates: Option<Coordinates>,
    /// Required to replace or remove a saved pair. Copy it exactly from get_locality. Omit for a missing position.
    previous_coordinates: Option<Coordinates>,
    /// Remove the saved position only when explicitly requested. Do not also set coordinates.
    #[serde(default)]
    clear_coordinates: bool,
    /// HTTPS locality article or short link on mineralienatlas.de. Omit to keep the current link.
    mineralienatlas_url: Option<String>,
    /// Remove the atlas link only when explicitly requested. Do not also supply a link.
    #[serde(default)]
    clear_mineralienatlas_url: bool,
}

#[derive(Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub(crate) struct Proposal {
    before: Locality,
    change: Change,
    // Nur im KI-Eingang. Ältere Vorschläge ohne Abgleich bleiben gesperrt.
    members: Option<[u8; 32]>,
}

// Eine gleich große Gruppe kann inzwischen andere Stufen enthalten. Die Prüfsumme
// der sortierten IDs bleibt auch bei großen Fundorten unter dem Dateilimit.
fn members(db: &Connection, place: i64) -> rusqlite::Result<[u8; 32]> {
    let mut stmt =
        db.prepare_cached("SELECT id FROM active_specimen WHERE place_id=? ORDER BY id")?;
    let mut hash = Sha256::new();
    for id in stmt.query_map([place], |r| r.get::<_, i64>(0))? {
        hash.update(id?.to_le_bytes());
    }
    Ok(hash.finalize().into())
}

impl Change {
    pub fn proposal(self, db: &Connection) -> Result<Proposal> {
        // Fundort und zugehörige Stufen aus demselben Lesestand übernehmen.
        let tx = db.unchecked_transaction()?;
        let proposal = Proposal {
            before: get(&tx, self.id)?,
            members: Some(members(&tx, self.id)?),
            change: self,
        };
        tx.commit()?;
        proposal.check()?;
        Ok(proposal)
    }
}

impl Proposal {
    /// Beim Vorschlagen und beim Lesen der Datei dieselben Regeln anwenden.
    pub fn check(&self) -> Result<()> {
        let c = &self.change;
        ensure!(
            c.id == self.before.id && c.expected_name == self.before.name,
            "The locality name does not match. Check get_locality again."
        );
        ensure!(
            !c.clear_coordinates || c.coordinates.is_none(),
            "Choose either coordinates or clear_coordinates."
        );
        ensure!(
            !c.clear_mineralienatlas_url || c.mineralienatlas_url.is_none(),
            "Choose either mineralienatlas_url or clear_mineralienatlas_url."
        );
        if let Some(point) = c.coordinates {
            ensure!(
                locations::valid(point.lat, point.lon),
                "Latitude must be between -90 and 90 and longitude between -180 and 180."
            );
        }
        if c.coordinates.is_some() || c.clear_coordinates {
            ensure!(
                c.previous_coordinates == self.before.coordinates,
                "The saved position does not match previous_coordinates. Check get_locality again."
            );
        } else {
            ensure!(
                c.previous_coordinates.is_none(),
                "Supply the new coordinates or clear_coordinates."
            );
        }
        let url = c
            .mineralienatlas_url
            .as_deref()
            .map(atlas::checked)
            .transpose()
            .map_err(|_| anyhow!("Use a valid HTTPS Mineralienatlas article or short link."))?;
        ensure!(
            (c.coordinates.is_some() || c.clear_coordinates)
                && c.coordinates != self.before.coordinates
                || (url.is_some() || c.clear_mineralienatlas_url)
                    && url != self.before.mineralienatlas_url,
            "No change to the locality."
        );
        Ok(())
    }

    pub fn specimens(&self) -> i64 {
        self.before.specimens
    }

    pub fn review(&self, db: &Connection) -> Result<Review> {
        let seen = &self.before;
        let current =
            get(db, seen.id).context("Dieser Fundort ist nicht mehr in deiner Sammlung.")?;
        ensure!(
            seen.name == current.name && seen.country == current.country,
            "Die ID gehört inzwischen zu einem anderen Fundort."
        );
        let mut stale =
            seen.specimens != current.specimens || self.members != Some(members(db, seen.id)?);
        let mut after = current.clone();
        let c = &self.change;
        if (c.coordinates.is_some() || c.clear_coordinates) && c.coordinates != seen.coordinates {
            stale |= seen.coordinates != current.coordinates
                || seen.position_source != current.position_source;
            after.coordinates = c.coordinates;
            after.position_source = None;
        }
        if c.mineralienatlas_url.is_some() || c.clear_mineralienatlas_url {
            let url = c
                .mineralienatlas_url
                .as_deref()
                .map(atlas::checked)
                .transpose()?;
            if url != seen.mineralienatlas_url {
                stale |= seen.mineralienatlas_url != current.mineralienatlas_url;
                after.mineralienatlas_url = url;
            }
        }
        Ok(Review {
            before: current,
            after,
            stale,
        })
    }

    pub fn apply(&self, db: &mut Connection) -> Result<bool> {
        // Erneute Prüfung und beide Schreibvorgänge gehören in dieselbe Transaktion.
        let tx = db.transaction()?;
        let Ok(Review {
            before,
            after,
            stale: false,
        }) = self.review(&tx)
        else {
            return Ok(false);
        };
        if before.coordinates != after.coordinates {
            locations::locate(
                &tx,
                before.id,
                after.coordinates.map(|p| p.lat),
                after.coordinates.map(|p| p.lon),
            )?;
        }
        if before.mineralienatlas_url != after.mineralienatlas_url {
            atlas::set(&tx, before.id, after.mineralienatlas_url.as_deref())?;
        }
        tx.commit()?;
        Ok(true)
    }
}

#[derive(Serialize)]
pub(crate) struct Review {
    before: Locality,
    after: Locality,
    stale: bool,
}
