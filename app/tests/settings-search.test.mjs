import assert from "node:assert/strict";
import test from "node:test";
import {
  settingsGroups,
  settingsTabs,
  tabLabel,
} from "../src/settingsSearch.ts";
import { customFieldTemplates } from "../src/customFieldTemplates.ts";
import { setLanguage } from "../src/i18n.ts";

const collection = {
  count: 12,
  unassigned: 3,
  mapEnabled: true,
  mcp: "off",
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
  assert.deepEqual(ids("HTML"), ["htmlEnabled", "mcp"]);
  for (const word of ["Webgalerie", "Base64", "website"])
    assert.deepEqual(ids(word), ["htmlEnabled"], word);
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

test("custom fields are discoverable by template, type, name and unit in either language", (context) => {
  context.after(() => setLanguage("de"));
  const withFields = {
    ...collection,
    customFields: [{ name: "Dichteprüfung", unit: "g/cm³" }],
  };
  assert.ok(settingsTabs.includes("Eigene Felder"));
  assert.deepEqual(ids("", "Eigene Felder", empty), ["customFields"]);
  for (const language of ["en", "de"]) {
    setLanguage(language);
    assert.equal(
      tabLabel("Eigene Felder"),
      language === "en" ? "Custom fields" : "Eigene Felder",
    );
    for (const term of [
      "Eigene Felder",
      "Custom fields",
      "Zahl Einheit",
      "Multiline text",
      "Dichtepruefung",
      "g/cm³",
      ...customFieldTemplates.flatMap(({ name }) => name),
    ]) {
      assert.ok(ids(term, "Fotos", withFields).includes("customFields"), term);
    }
    assert.ok(!ids("Dichteprüfung", "Fotos", empty).includes("customFields"));
  }
});

test("the seven individual templates use the intended types and units", () => {
  assert.deepEqual(
    customFieldTemplates.map(({ name, kind, unit }) => [name[0], kind, unit]),
    [
      ["Länge", "number", "mm"],
      ["Breite", "number", "mm"],
      ["Höhe", "number", "mm"],
      ["Gewicht", "number", "g"],
      ["Beschreibung", "multiline", ""],
      ["Aufbewahrungsort", "text", ""],
      ["Erwerbsdatum", "date", ""],
    ],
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
  const rows = [
    "mcp",
    "mcpAcquisition",
    "mcpCustomFields",
    "mcpConfig",
    "mcpCommand",
  ];
  const allowed = { ...collection, mcp: "read" };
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

test("the separate HTML export folder permission requires Read and suggest", (context) => {
  context.after(() => setLanguage("de"));
  const suggest = { ...collection, mcp: "suggest" };
  for (const language of ["en", "de"]) {
    setLanguage(language);
    for (const query of [
      "MCP HTML",
      "Exportordner",
      "AI export folder",
      "Ordner freigeben",
      "Change folder",
    ]) {
      assert.deepEqual(ids(query), ["mcp"], query);
      assert.deepEqual(
        ids(query, "Fotos", suggest),
        ["mcp", "mcpHtmlFolder"],
        query,
      );
    }
    for (const query of ["Freigabe aufheben", "Revoke access"]) {
      for (const mcp of ["off", "read"])
        assert.deepEqual(
          ids(query, "Experimente", { ...collection, mcp }),
          [],
          query,
        );
      assert.deepEqual(ids(query, "Fotos", suggest), ["mcpHtmlFolder"], query);
    }
    const [group] = settingsGroups("", "Experimente", suggest);
    assert.equal(
      group.rows.find((row) => row.id === "mcpHtmlFolder").title,
      language === "en" ? "HTML export folder" : "Ordner für HTML-Exporte",
    );
  }
});

test("AI access descriptions and individual setup actions are searchable in either language", () => {
  const allowed = { ...collection, mcp: "read" };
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
    ["Eigene Felder einbeziehen", "mcpCustomFields"],
    ["Include custom fields", "mcpCustomFields"],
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

test("spreadsheet import is searchable in both languages for empty collections only", () => {
  for (const query of [
    "CSV",
    "XLSX",
    "ODS",
    "Excel import",
    "Spalten zuordnen",
    "column mapping",
  ]) {
    assert.ok(ids(query, "Fotos", empty).includes("import"), query);
    assert.ok(!ids(query, "Fotos", collection).includes("import"), query);
  }
});
