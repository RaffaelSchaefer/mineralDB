CREATE TABLE location_match (
    place_id INTEGER PRIMARY KEY REFERENCES place(id) ON DELETE CASCADE,
    source TEXT NOT NULL,
    kind TEXT NOT NULL CHECK(kind IN ('mine', 'locality', 'review')),
    undoable INTEGER NOT NULL CHECK(undoable IN (0, 1))
);

-- Auch ein manuelles Speichern derselben Position löst sie vom Vorschlag.
-- Ein neuer Vorschlag wird erst nach dem Setzen der Koordinaten verknüpft.
CREATE TRIGGER clear_location_match AFTER UPDATE OF lat, lon, name ON place
BEGIN
    DELETE FROM location_match WHERE place_id = OLD.id;
END;
PRAGMA user_version=6;
