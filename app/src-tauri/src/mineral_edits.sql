-- Nur die ausdrücklich geänderten Felder, gemeinsam mit ihrer Quelle.
-- Der Schlüssel bezeichnet eine Katalog-ID oder einen unbestimmten Namen.
CREATE TABLE mineral_edit (
    key TEXT PRIMARY KEY,
    edit TEXT NOT NULL CHECK(json_valid(edit))
) WITHOUT ROWID;
PRAGMA user_version=10;
