CREATE TABLE trash (
    specimen_id INTEGER PRIMARY KEY REFERENCES specimen(id) ON DELETE CASCADE,
    deleted_at INTEGER NOT NULL,
    expires_at INTEGER NOT NULL
);
CREATE INDEX trash_expiry ON trash(expires_at);

-- Während der Aufbewahrung bleiben Originaldaten, Suchtext und Verknüpfungen erhalten.
CREATE VIEW active_specimen AS
    SELECT * FROM specimen WHERE id NOT IN (SELECT specimen_id FROM trash);
CREATE VIEW active_photo AS
    SELECT * FROM photo WHERE specimen_id NOT IN (SELECT specimen_id FROM trash);
PRAGMA user_version=3;
