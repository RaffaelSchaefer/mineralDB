CREATE TABLE place (
    id INTEGER PRIMARY KEY,
    name TEXT UNIQUE NOT NULL,
    country TEXT NOT NULL,
    lat REAL CHECK(lat BETWEEN -90 AND 90),
    lon REAL CHECK(lon BETWEEN -180 AND 180),
    CHECK((lat IS NULL) = (lon IS NULL))
);
CREATE TABLE specimen (
    id INTEGER PRIMARY KEY,
    code TEXT NOT NULL COLLATE NOCASE,
    sort_key TEXT NOT NULL,
    mineral TEXT NOT NULL,
    place_id INTEGER REFERENCES place(id),
    form TEXT NOT NULL,
    companions TEXT NOT NULL,
    kind TEXT NOT NULL,
    source TEXT NOT NULL,
    year TEXT NOT NULL,
    price TEXT NOT NULL,
    cents INTEGER,
    currency TEXT NOT NULL CHECK(currency IN ('DM', 'EUR')),
    photo_ref INTEGER NOT NULL,
    original TEXT
);
CREATE INDEX catalog ON specimen(sort_key);
CREATE INDEX by_code ON specimen(code);
CREATE INDEX by_place ON specimen(place_id);
CREATE TABLE photo (
    id INTEGER PRIMARY KEY,
    specimen_id INTEGER NOT NULL REFERENCES specimen(id),
    path TEXT NOT NULL,
    UNIQUE(specimen_id,path)
);
CREATE VIRTUAL TABLE search USING fts5(terms,tokenize='trigram');
PRAGMA user_version=2;
