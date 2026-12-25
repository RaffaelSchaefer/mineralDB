import assert from "node:assert/strict";
import test from "node:test";
import { settingsGroups, settingsTabs } from "../src/settingsSearch.ts";

const collection = {
  count: 12,
  unassigned: 3,
  mapEnabled: true,
  mcp: false,
};
const empty = { ...collection, count: 0, unassigned: 0 };
const withoutMap = { ...collection, mapEnabled: false };

function ids(query, tab = "Allgemein", context = collection) {
  return settingsGroups(query, tab, context).flatMap((group) =>
    group.rows.map((row) => row.id),
  );
}

test("blank searches show only the selected settings tab", () => {
  const general = new Set([
    "language",
    "theme",
    "size",
    "convert",
    "tutorial",
    "licenses",
  ]);
  for (const query of ["", "  \t "]) {
    assert.deepEqual(new Set(ids(query)), general);
    const features = ids(query, "Funktionen");
    assert.ok(features.includes("mapEnabled"));
    assert.ok(!features.includes("theme"));
  }
});

test("search across tabs accepts German spellings, case and synonyms", () => {
  for (const query of ["  Schriftgroesse ", "schriftgröße", "SCHRIFT GROSSE"])
    assert.deepEqual(ids(query, "Fotos"), ["size"], query);
  assert.deepEqual(ids("dunkel", "Daten & Sicherung"), ["theme"]);
  assert.deepEqual(new Set(ids("backup")), new Set(["backup", "restore"]));
  assert.deepEqual(ids("backup laden"), ["restore"]);
  assert.deepEqual(new Set(ids("Sicherung")), new Set(["backup", "restore"]));
  assert.ok(ids("etikett").includes("labelsEnabled"));
  for (const word of ["Dosengröße", "Blattprofil", "previous owner", "QR-Code"])
    assert.deepEqual(ids(word), ["labelsEnabled"], word);
  for (const word of [
    "Lapis",
    "Raumgruppe",
    "Härte",
    "Kristallsystem",
    "Strunz 9",
    "Zusammensetzung",
    "Massenanteil",
  ])
    assert.deepEqual(ids(word), ["mineralFacts"], word);
});

test("all search words must match the same setting", () => {
  assert.deepEqual(ids("dunkel schriftgröße"), []);
  assert.deepEqual(
    settingsGroups("xyz987keinTreffer", "Fotos", collection),
    [],
  );
});

test("a hidden map offers the map switch instead of location suggestions", () => {
  const enabled = ids("Karte");
  assert.ok(enabled.includes("mapEnabled"));
  assert.ok(ids("Fundorterkennung").includes("mapEnabled"));
  assert.ok(enabled.includes("locationSuggestions"));
  assert.deepEqual(ids("Fundorterkennung", "Fotos", withoutMap), [
    "mapEnabled",
  ]);
  assert.ok(!ids("", "Funktionen", withoutMap).includes("locationSuggestions"));
});

test("setup and acquisition appear only after allowing access for AI assistants", () => {
  const rows = ["mcp", "mcpAcquisition", "mcpConfig", "mcpCommand"];
  const allowed = { ...collection, mcp: true };
  for (const query of [
    "MCP",
    "Claude",
    "KI-Assistenten",
    "AI assistants",
    "Experimente",
    "Experiments",
  ]) {
    assert.deepEqual(ids(query), ["mcp"], query);
    assert.deepEqual(ids(query, "Fotos", allowed), rows, query);
  }
  assert.ok(settingsTabs.includes("Experimente"));
  assert.deepEqual(ids("", "Experimente"), ["mcp"]);
  assert.deepEqual(ids("", "Experimente", allowed), rows);
  assert.ok(!ids("", "Funktionen", allowed).some((id) => rows.includes(id)));
  for (const query of ["nur lesen", "Read only", "vorschlagen ändern"])
    assert.deepEqual(ids(query), ["mcp"], query);
});

test("AI access descriptions and individual setup actions are searchable in either language", () => {
  const allowed = { ...collection, mcp: true };
  for (const query of [
    "KI Fotovorschauen",
    "KI Etikettendesigns",
    "AI print jobs",
    "AI photo previews",
    "KI Vorschläge",
  ])
    assert.deepEqual(ids(query), ["mcp"], query);
  for (const [query, row] of [
    ["Eintrag kopieren", "mcpConfig"],
    ["Copy entry", "mcpConfig"],
    ["Befehl kopieren", "mcpCommand"],
    ["Copy command", "mcpCommand"],
    ["Erwerbsart", "mcpAcquisition"],
  ]) {
    assert.deepEqual(ids(query, "Fotos", allowed), [row], query);
    assert.deepEqual(ids(query), [], query);
  }
});

test("data and photo actions depend on the collection and unmatched files", () => {
  const before = ids("", "Daten & Sicherung", empty);
  const after = ids("", "Daten & Sicherung", collection);
  assert.ok(before.includes("import") && !before.includes("export"));
  assert.ok(after.includes("export") && !after.includes("import"));
  assert.ok(ids("", "Fotos", collection).includes("saveUnassigned"));
  assert.ok(
    !ids("", "Fotos", { ...collection, unassigned: 0 }).includes(
      "saveUnassigned",
    ),
  );
});
