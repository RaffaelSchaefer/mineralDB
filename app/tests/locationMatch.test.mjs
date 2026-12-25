import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { gunzipSync } from "node:zlib";
import { createMatcher } from "../src/locationMatch.ts";
import { setLanguage } from "../src/i18n.ts";
import {
  candidateType,
  categories,
  matchNote,
  prepareSelection,
} from "../src/locationSelection.ts";

// Deliberately synthetic: a mine near a town, a homonym far away, a town in
// another country, and an administrative centre far from the actual mine.
const mine = [
  "Q1",
  "Grube König",
  "DE",
  48,
  8,
  "M",
  "Q820477",
  "01",
  "",
  ["King Mine"],
];
const town = ["2", "Talstadt", "DE", 48.05, 8, "P", "PPL", "01", "", []];
const region = ["3", "Südland", "DE", 50, 8, "A", "ADM1", "01", "", []];
const other = [
  "way/4",
  "Grube König",
  "DE",
  51,
  10,
  "M",
  "quarry",
  "02",
  "",
  [],
];
const foreign = ["5", "Talstadt", "CH", 47, 8, "P", "PPL", "01", "", []];
const glacier = [
  "6",
  "Steingletscher",
  "CH",
  47.1,
  8,
  "T",
  "GLCR",
  "01",
  "",
  [],
];
const lookup = createMatcher([mine, town, region, other, foreign, glacier]);

test("dates, diacritics, aliases and mine stems preserve the original source", () => {
  for (const name of [
    "Grube König 7´1996",
    "GRUBE KONIG 01.08.1999",
    "King Mine",
    "Silbergrube König",
    "Grube König (1994)",
  ]) {
    const result = lookup({
      name: name + " bei Talstadt, Deutschland",
      country: "",
    });
    assert.equal(result.kind, "mine", name);
    assert.deepEqual(result.point, {
      name: "Grube König",
      type: "Abbaustelle",
      lat: 48,
      lon: 8,
      source: "https://www.wikidata.org/wiki/Q1",
    });
    assert.match(result.note, /Talstadt/);
    assert.equal(result.alternative, undefined);
  }
});

test("worker results change display language without rematching or changing the saved locality", (ctx) => {
  ctx.after(() => setLanguage("de"));
  const place = {
    id: 17,
    name: "Grube König bei Talstadt",
    country: "Deutschland",
    count: 1,
  };
  const match = structuredClone(lookup(place));
  const rows = [{ place, match }];
  const selection = new Map([[place.id, match.point]]);
  const saved = prepareSelection(rows, selection);
  assert.equal(saved.locations[0].name, place.name);
  assert.equal(matchNote(match), "Name der Abbaustelle und Talstadt");
  setLanguage("en");
  assert.equal(categories[match.kind](), "Mining sites");
  assert.equal(candidateType(match.point), "Mining site");
  assert.equal(matchNote(match), "Mining site name and Talstadt");
  assert.equal(match.point.name, "Grube König");
  assert.deepEqual(prepareSelection(rows, selection), saved);
  setLanguage("de");
  assert.equal(categories[match.kind](), "Abbaustellen");
  assert.equal(candidateType(match.point), "Abbaustelle");
});

test("homonyms with equally good evidence are for review, even in one country", () => {
  const result = lookup({ name: "Grube König", country: "Deutschland" });
  assert.equal(result.kind, "review");
  assert.equal(
    result.alternative.source,
    "https://www.openstreetmap.org/way/4",
  );
  assert.equal(lookup({ name: "Talstadt", country: "" }).kind, "review");
  assert.equal(lookup({ name: "Talstadt", country: "DE" }).kind, "review");
  assert.equal(
    lookup({ name: "Talstadt", country: "Schweiz" }).point.source,
    "https://www.geonames.org/5",
  );
  assert.equal(lookup({ name: "Talstadt", country: "Österreich" }), undefined);
});

test("province codes resolve a conflict, countries and regions are never pins", () => {
  assert.equal(
    lookup({ name: "Grube König, Südland", country: "Germany" }).kind,
    "mine",
  );
  assert.equal(
    lookup({ name: "Grube König, Südland", country: "Germany" }).point.lat,
    48,
  );
  assert.equal(
    lookup({ name: "Südland, Deutschland", country: "" }),
    undefined,
  );
  assert.equal(lookup({ name: "Deutschland", country: "DE" }), undefined);
  assert.equal(
    lookup({ name: "Grube König, Talstadt, Schweiz", country: "DE" }),
    undefined,
  );
  const mismatch = createMatcher([region, other]);
  assert.equal(
    mismatch({ name: "Grube König, Südland, Deutschland", country: "" }),
    undefined,
  );
});

test("historical ISO codes do not hide the present country", () => {
  for (const [country, code] of [
    ["Großbritannien", "GB"],
    ["Russland", "RU"],
    ["Frankreich", "FR"],
  ]) {
    const resolve = createMatcher([mine.with(2, code), town.with(2, code)]);
    assert.equal(
      resolve({ name: "Grube König, Talstadt", country }).kind,
      "mine",
    );
  }
});

test("a named glacier is a locality, a town near a missing quarry is only a vicinity", () => {
  const result = lookup({
    name: "Steingletscher, Talstadt, Schweiz",
    country: "",
  });
  assert.equal(result.kind, "locality");
  assert.equal(result.point.type, "Gletscher");
  assert.equal(
    lookup({ name: "Steinbruch Achse, Talstadt, CH", country: "" }).kind,
    "nearby",
  );
  assert.equal(
    lookup({ name: "Steinbruch Talstadt, Deutschland", country: "" }),
    undefined,
  );
  assert.equal(lookup({ name: "Unbekannt", country: "" }), undefined);
  assert.equal(lookup({ name: "", country: "Deutschland" }), undefined);
});

test("a second provider nearby can support a mine, never a competing settlement", () => {
  const second = [
    "node/7",
    "Grube König",
    "DE",
    48.001,
    8,
    "M",
    "quarry",
    "",
    "",
    [],
  ];
  const hint = { name: "Grube König", country: "Deutschland" };
  assert.equal(createMatcher([mine])(hint).kind, "review");
  const result = createMatcher([second, mine])(hint);
  assert.equal(result.kind, "mine");
  assert.equal(result.alternative, undefined);
  assert.equal(result.point.source, "https://www.wikidata.org/wiki/Q1");
  const competing = ["8", "Talstadt", "DE", 48.1, 8, "M", "MN", "01", "", []];
  const uncertain = createMatcher([town, competing, region])({
    name: "Talstadt, Südland",
    country: "Deutschland",
  });
  assert.equal(uncertain.kind, "review");
  assert.notEqual(uncertain.point.type, uncertain.alternative.type);
});

test("discard malformed references and never equate different shaft numbers", () => {
  for (const [index, value] of [
    [0, "node/1?url=evil"],
    [3, NaN],
    [3, 91],
    [4, -181],
  ]) {
    const bad = mine.with(index, value);
    assert.equal(
      createMatcher([bad])({ name: "Grube König", country: "Deutschland" }),
      undefined,
    );
  }
  assert.equal(
    lookup({ name: "Grube König 2", country: "Deutschland" }),
    undefined,
  );
  const withShaft = createMatcher([
    mine.with(1, "Grube König (Schacht 7)"),
    town,
  ]);
  function shaft(n) {
    return withShaft({
      name: "Grube König (Schacht " + n + "), Talstadt, Deutschland",
      country: "",
    });
  }
  assert.equal(shaft(7).kind, "mine");
  assert.equal(shaft(8).kind, "nearby");
  assert.equal(
    lookup({ name: "Grube König (Schacht 8), Talstadt", country: "DE" }).kind,
    "nearby",
  );
  assert.equal(
    withShaft({ name: "Grube König, Talstadt", country: "DE" }).kind,
    "nearby",
  );
});

test("bundled directories distinguish named workings, terrain and a town sharing a mine name", () => {
  const refs = ["wikidata", "osm", "geonames"].flatMap((file) => {
    const path = new URL(
      "../src/gazetteer/" + file + ".json.gz",
      import.meta.url,
    );
    return JSON.parse(gunzipSync(readFileSync(path)).toString("utf8"));
  });
  const resolve = createMatcher(refs);
  const check = (name) => resolve({ name, country: "" });
  const clara = check("Grube Clara bei Wolfach, Deutschland");
  assert.equal(clara.kind, "mine");
  assert.equal(clara.point.source, "https://www.wikidata.org/wiki/Q1549893");
  const quarry = check("Mineraliengrube Lengenbach, Kanton Wallis, Schweiz");
  assert.equal(quarry.kind, "mine");
  assert.equal(
    quarry.point.source,
    "https://www.openstreetmap.org/node/317057340",
  );
  const glacierResult = check("Wannigletscher, Wallis, Schweiz");
  assert.equal(glacierResult.kind, "locality");
  assert.equal(glacierResult.point.type, "Gletscher");
  assert.match(
    glacierResult.point.source,
    /^https:\/\/www\.geonames\.org\/\d+$/,
  );
  const tsumeb = check("Tsumeb, Namibia");
  assert.equal(tsumeb.kind, "review");
  assert.deepEqual(
    new Set([tsumeb.point.type, tsumeb.alternative.type]),
    new Set(["Siedlung", "Abbaustelle"]),
  );
});
