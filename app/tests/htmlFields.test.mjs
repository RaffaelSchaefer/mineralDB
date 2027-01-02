import assert from "node:assert/strict";
import test, { afterEach } from "node:test";
import { allFields } from "../src/factFields.ts";
import { htmlCard, htmlFields } from "../src/htmlFields.ts";
import { setLanguage } from "../src/i18n.ts";
import { listOrder } from "../src/navigation.ts";
import { htmlCards } from "../src/publicHtml.ts";

afterEach(() => setLanguage("de"));

const meta = {
  customFields: [
    { id: 8, name: "Gewicht", kind: "number", unit: "g", visible: true },
    { id: 9, name: "Quelle", kind: "multiline", unit: "", visible: false },
  ],
  mineralEdits: {},
  places: [{ id: 5, lat: 0, lon: 12.3456789 }],
};
const row = {
  id: 42,
  code: "M-2",
  mineral: "Pyrit",
  place: "Berg",
  country: "Land",
  placeId: 5,
  companions: "Quarz",
  form: "Würfel",
  kind: "Kauf",
  source: "Privat",
  year: "2001",
  price: "2 DM",
  cents: 1225,
  currency: "EUR",
  provenance: "Sammlung A",
  customValues: { 8: "2.5", 9: "Notiz\n</script>", 10: "Unbekannt" },
  photo: 421,
  original: "/Users/secret/original.jpg",
};
function choose(...keys) {
  return htmlFields(meta).filter((f) => keys.includes(f.key));
}

test("HTML defaults never include acquisition, previous owner, coordinates or custom columns", () => {
  const fields = htmlFields(meta);
  assert.equal(new Set(fields.map((f) => f.key)).size, fields.length);
  const selected = fields.filter((f) => f.selected);
  assert.ok(selected.every((f) => ["basic", "facts"].includes(f.group)));
  assert.deepEqual(htmlCard(row, meta, selected), {
    id: 42,
    title: "Pyrit",
    subtitle: "M-2",
    place: "Berg",
    details: [
      ["Land", "Land"],
      ["Paragenese", "Quarz"],
      ["Ausprägung", "Würfel"],
      ["Formel", "FeS₂"],
      ["Kristallsystem", "kubisch"],
    ],
  });
  assert.deepEqual(htmlCard(row, meta, []), {
    id: 42,
    title: "",
    subtitle: "",
    place: "",
    details: [],
  });
});

test("the location caption only contains the explicitly selected place", () => {
  const country = htmlCard(row, meta, choose("country"));
  assert.equal(country.place, "");
  assert.deepEqual(country.details, [["Land", "Land"]]);
  const place = htmlCard(row, meta, choose("place"));
  assert.equal(place.place, "Berg");
  assert.deepEqual(place.details, []);
});

test("private fields are independent even with duplicate labels, hidden columns and a zero coordinate", () => {
  assert.deepEqual(htmlCard(row, meta, choose("custom:9")).details, [
    ["Quelle", "Notiz\n</script>"],
  ]);
  assert.deepEqual(htmlCard(row, meta, choose("source")).details, [
    ["Quelle", "Privat"],
  ]);
  assert.deepEqual(
    htmlCard({ ...row, placeId: null }, meta, choose("coordinates")).details,
    [],
  );
  setLanguage("en");
  const fields = htmlFields(meta).filter(
    (f) => f.group === "private" || f.key === "custom:8",
  );
  assert.deepEqual(htmlCard(row, meta, fields).details, [
    ["Acquisition type", "Purchase"],
    ["Source", "Privat"],
    ["Year", "2001"],
    ["Price", "2 DM"],
    ["Value", "€12.25"],
    ["Previous owner", "Sammlung A"],
    ["Exact coordinates", "0, 12.3456789"],
    ["Gewicht", "2.5 g"],
  ]);
});

test("each property can be selected without exposing the name, unselected values or editorial notes", () => {
  assert.deepEqual(
    htmlFields(meta)
      .filter((f) => f.group === "facts")
      .map((f) => f.key),
    allFields,
  );
  const edits = {
    "name:pyrit": {
      name: "Pyrit",
      note: "Privat",
      values: { formula: "Ag", lapis: "A" },
    },
  };
  assert.deepEqual(
    htmlCard(row, { ...meta, mineralEdits: edits }, choose("formula")),
    {
      id: 42,
      title: "",
      subtitle: "",
      place: "",
      details: [["Formel", "Ag"]],
    },
  );
  setLanguage("en");
  assert.deepEqual(
    htmlCard(row, meta, choose("system", "strunz", "dana")).details,
    [
      ["Crystal system", "cubic"],
      ["Strunz 9", "2.EB.05a"],
      ["Dana 8", "02.12.01.01"],
    ],
  );
  assert.deepEqual(htmlCard(row, meta, choose("composition")).details, [
    ["Composition (mass fraction)", "Fe 46.55% · S 53.45%"],
  ]);
  assert.deepEqual(
    htmlCard({ ...row, mineral: "Unknown" }, meta, choose("formula")).details,
    [],
  );
});

test("class names only accompany explicitly selected classifications", () => {
  const quartz = { ...row, mineral: "Quarz" };
  const details = (...keys) => htmlCard(quartz, meta, choose(...keys)).details;
  assert.deepEqual(details("mineralClass"), []);
  assert.deepEqual(details("strunz"), [["Strunz 9", "4.DA.05"]]);
  assert.deepEqual(details("strunz", "dana", "mineralClass"), [
    ["Strunz 9", "4.DA.05 – Oxide"],
    ["Dana 8", "75.01.03.01 – Gerüstsilikate"],
  ]);
  setLanguage("en");
  assert.deepEqual(details("strunz", "mineralClass"), [
    ["Strunz 9", "4.DA.05 – Oxides"],
  ]);
});

test("three marked specimens or all twenty results keep Excel list order", () => {
  const ids = Array.from({ length: 20 }, (_, i) => 20 - i);
  const selection = new Set([2, 19, 11]);
  const fields = choose("code");
  const cards = () =>
    listOrder(ids, selection).map(
      (id) => htmlCard({ ...row, id, code: String(id) }, meta, fields).subtitle,
    );
  assert.deepEqual(cards(), ["19", "11", "2"]);
  selection.clear();
  assert.deepEqual(cards(), ids.map(String));
});

test("MCP cards only use explicitly selected public fields and bundled facts", () => {
  const mineralEdits = {
    "name:pyrit": { name: "Pyrit", note: "Privat", values: { formula: "Ag" } },
  };
  const input = {
    language: "en",
    fields: [
      "formula",
      "source",
      "price",
      "year",
      "kind",
      "value",
      "provenance",
      "coordinates",
      "custom:8",
      "custom:9",
      "original",
      "photo",
    ],
    rows: [{ ...row, mineralEdits }],
    mineralEdits,
    customFields: meta.customFields,
    places: meta.places,
  };
  assert.deepEqual(JSON.parse(htmlCards(JSON.stringify(input))), [
    {
      id: 42,
      title: "",
      subtitle: "",
      place: "",
      details: [["Formula", "FeS₂"]],
    },
  ]);
});

test("without Intl the MCP renderer matches the app in both languages and keeps row order", () => {
  const rows = [
    row,
    { ...row, id: 5, mineral: "Enneasartorit" },
    { ...row, id: 12, mineral: "Unknown" },
  ];
  const nativeIntl = globalThis.Intl;
  for (const language of ["en", "de"]) {
    setLanguage(language);
    const fields = htmlFields(meta).filter(
      (field) => field.group === "basic" || field.group === "facts",
    );
    const expected = rows.map((r) => htmlCard(r, meta, fields));
    const input = JSON.stringify({
      language,
      fields: fields.map((f) => f.key),
      rows,
    });
    setLanguage(language === "de" ? "en" : "de");
    try {
      globalThis.Intl = undefined;
      assert.deepEqual(JSON.parse(htmlCards(input)), expected);
    } finally {
      globalThis.Intl = nativeIntl;
    }
  }
});
