-- Die Dosenmaße und der ausdrücklich eingetragene Vorbesitz gehören zur Stufe.
CREATE TABLE specimen_label (
    specimen_id INTEGER PRIMARY KEY REFERENCES specimen(id) ON DELETE CASCADE,
    width REAL,
    height REAL,
    provenance TEXT NOT NULL DEFAULT '' CHECK(length(provenance) <= 500),
    CHECK((width IS NULL) = (height IS NULL)),
    CHECK(width > 0 AND width <= 5080 AND height > 0 AND height <= 5080)
);

CREATE TABLE label_queue (
    position INTEGER PRIMARY KEY,
    specimen_id INTEGER NOT NULL UNIQUE REFERENCES specimen(id) ON DELETE CASCADE
);

-- Beim Wiederherstellen aus dem Papierkorb bleiben die Dosenmaße erhalten.
CREATE TRIGGER remove_queued_label AFTER INSERT ON trash
BEGIN
    DELETE FROM label_queue WHERE specimen_id = NEW.specimen_id;
END;

-- Der Editor versioniert das Dokument mitsamt Standarddesign und eingebetteten Logos.
CREATE TABLE label_library (
    id INTEGER PRIMARY KEY CHECK(id = 1),
    document TEXT NOT NULL
);
PRAGMA user_version=7;
