-- Gelöschte IDs dürfen nicht wieder auf neue Felder verweisen.
CREATE TABLE custom_field (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL UNIQUE COLLATE NOCASE CHECK(length(name) BETWEEN 1 AND 100),
    kind TEXT NOT NULL CHECK(kind IN ('number', 'text', 'multiline', 'date')),
    unit TEXT NOT NULL DEFAULT '' CHECK(length(unit) <= 30 AND (kind = 'number' OR unit = '')),
    visible INTEGER NOT NULL DEFAULT 0 CHECK(visible IN (0, 1))
);

-- Leere Felder belegen keine Zeile. Zahlen als exakte Dezimalzeichenfolge,
-- Kalenderdaten als YYYY-MM-DD. Die Zuordnung übersteht auch eine neue Nummer.
CREATE TABLE custom_value (
    specimen_id INTEGER NOT NULL REFERENCES specimen(id) ON DELETE CASCADE,
    field_id INTEGER NOT NULL REFERENCES custom_field(id) ON DELETE CASCADE,
    value TEXT NOT NULL CHECK(length(value) BETWEEN 1 AND 32767),
    PRIMARY KEY (specimen_id, field_id)
) WITHOUT ROWID;
CREATE INDEX custom_value_by_field ON custom_value(field_id);
CREATE VIRTUAL TABLE custom_search USING fts5(terms,tokenize='trigram');
PRAGMA user_version=8;
