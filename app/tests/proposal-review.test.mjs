import assert from "node:assert/strict";
import test from "node:test";
import { localizeError, setLanguage } from "../src/i18n.ts";
import {
  acceptLabel,
  batch,
  customDifferences,
  localityDifferences,
  reviewGroups,
  reviewPosition,
  wordChanges,
} from "../src/proposalReview.ts";

const fluorit = {
  code: "A1",
  mineral: "Fluorit",
  place: "Wölsendorf",
  source: "Privatverkauf",
  year: "1998",
  cents: 8500,
};
const edit = {
  name: "01",
  id: 1,
  before: fluorit,
  after: { ...fluorit, code: "B2", mineral: "Flussspat", place: "Grube Clara" },
  duplicate: null,
  stale: false,
};
const addition = {
  ...edit,
  name: "02",
  id: null,
  before: { mineral: "", code: "", place: "" },
  after: { mineral: "Azurit", code: "N1", place: "Tsumeb" },
};
const stale = { ...edit, name: "03", stale: true };
const duplicate = { ...addition, name: "04", duplicate: "Quarz" };
const unreadable = { name: "05", error: "Dieser Vorschlag ist nicht lesbar." };
const entries = [edit, addition, stale, duplicate, unreadable];

test("custom values retain zero, units and dates, conflicting changes cannot be forced", (ctx) => {
  ctx.after(() => setLanguage("de"));
  const custom = [
    {
      field: { id: 3, name: "Länge", kind: "number", unit: "mm" },
      before: "0",
      after: "12.5",
    },
    {
      field: { id: 4, name: "Tag", kind: "date", unit: "" },
      before: "2024-02-29",
      after: "",
    },
  ];
  assert.deepEqual(customDifferences(custom), [
    { label: "Länge · Zahl", old: "0 mm", next: "12,5 mm" },
    { label: "Tag · Datum", old: "29.02.2024", next: "" },
  ]);
  setLanguage("en");
  assert.deepEqual(customDifferences(custom), [
    { label: "Länge · Number", old: "0 mm", next: "12.5 mm" },
    { label: "Tag · Date", old: "02/29/2024", next: "" },
  ]);
  assert.equal(acceptLabel({ ...edit, custom }), "Accept");
  assert.equal(acceptLabel({ ...stale, custom }), undefined);
  assert.deepEqual(batch([{ ...stale, custom }], "accept").names, []);
  assert.deepEqual(reviewGroups([{ ...edit, custom }], "12.5").all, []);
});

test("shared localities are searchable, individually accepted and blocked on conflict", () => {
  const before = {
    id: 17,
    name: "Wölsendorf",
    country: "Deutschland",
    specimens: 2,
    coordinates: null,
  };
  const after = { ...before, coordinates: { lat: 0, lon: -8.19 } };
  const change = { name: "06", locality: { before, after, stale: false } };
  const conflict = { name: "07", locality: { before, after, stale: true } };
  const pending = [edit, change, conflict];
  const groups = reviewGroups(pending, "");
  assert.deepEqual(groups.localities, [change, conflict]);
  assert.deepEqual(groups.edit, [edit]);
  assert.deepEqual(groups.labels, []);
  assert.deepEqual(groups.warning, [conflict]);
  assert.deepEqual(
    reviewGroups(pending, "wolsendorf deutschland 17").all,
    groups.localities,
  );
  assert.deepEqual(batch(pending, "accept").names, ["01"]);
  assert.deepEqual(batch(pending, "discard").names, ["01", "06", "07"]);
  assert.equal(acceptLabel(change), "Für Fundort übernehmen");
  assert.equal(acceptLabel(conflict), undefined);
  assert.equal(acceptLabel(stale), "Trotzdem übernehmen");
  assert.deepEqual(localityDifferences(change.locality), [
    { label: "Koordinaten", old: "", next: "0; -8,19" },
  ]);
});

test("locality review shows precise pairs, cleared links and automatic sources in English", (ctx) => {
  ctx.after(() => setLanguage("de"));
  setLanguage("en");
  const url = "https://www.geonames.org/123";
  const before = {
    coordinates: { lat: 12.12345671, lon: 8 },
    position_source: { kind: "locality", url, undoable: true },
    mineralienatlas_url: "https://www.mineralienatlas.de/?l=123",
  };
  const after = {
    coordinates: { lat: 12.12345672, lon: 8 },
    position_source: null,
    mineralienatlas_url: null,
  };
  const locality = { before, after, stale: false };
  assert.equal(acceptLabel({ locality }), "Apply to locality");
  assert.deepEqual(localityDifferences(locality), [
    { label: "Coordinates", old: "12.12345671, 8", next: "12.12345672, 8" },
    { label: "Position source", old: "Approximate position\n" + url, next: "" },
    { label: "Atlas link", old: before.mineralienatlas_url, next: "" },
  ]);
  assert.equal(
    localizeError("Die ID gehört inzwischen zu einem anderen Fundort."),
    "This ID now belongs to a different locality.",
  );
});

test("word comparison keeps offsets across punctuation, Unicode and repeated words", () => {
  const before = "Grube Clara, Oberwolfach, Deutschland";
  const after =
    "Grube Clara, Oberwolfach, Schwarzwald, Baden-Württemberg, Deutschland";
  const change = wordChanges(before, after);
  assert.deepEqual(change.removed, []);
  assert.deepEqual(
    change.added.map((word) => word[0]),
    ["Schwarzwald", "Baden-Württemberg"],
  );
  const form = "🟦 Würfel, 3 cm\nauf blauem Baryt, 3 cm";
  const corrected = form.replace("3 cm", "4 cm").replace("blauem ", "");
  const correction = wordChanges(form, corrected);
  assert.deepEqual(
    correction.removed.map((word) => word.index),
    [form.indexOf("3"), form.indexOf("blauem")],
  );
  assert.deepEqual(
    correction.added.map((word) => word.index),
    [corrected.indexOf("4")],
  );
  assert.equal(wordChanges("Quarz", "Pyrit"), undefined);
  assert.equal(wordChanges("a ".repeat(600), "b ".repeat(600)), undefined);
});

test("review filters distinguish new specimens, edits and issues requiring individual review", () => {
  const groups = reviewGroups(entries, "  ");
  assert.deepEqual(groups.all, entries);
  assert.deepEqual(groups.new, [addition, duplicate]);
  assert.deepEqual(groups.edit, [edit, stale]);
  assert.deepEqual(groups.warning, [stale, duplicate, unreadable]);
});

test("review search covers old and proposed identifiers and localities, never private values", () => {
  for (const query of ["A1 WOLSENDORF", "Fluorit B2", "flussspat clara"]) {
    assert.deepEqual(reviewGroups(entries, query).all, [edit, stale], query);
  }
  assert.deepEqual(reviewGroups(entries, "azu N1").new, [addition, duplicate]);
  for (const query of ["Privatverkauf", "1998", "8500", "Fluorit N1"])
    assert.deepEqual(reviewGroups(entries, query).all, [], query);
});

test("bulk actions freeze exact visible filenames before the live queue changes", () => {
  const visible = reviewGroups(entries, "A1").all;
  const accept = batch(visible, "accept");
  const discard = batch(visible, "discard");
  visible.push({ ...edit, name: "06" });
  assert.deepEqual(accept.names, ["01"]);
  assert.equal(accept.skipped, 1);
  assert.deepEqual(discard.names, ["01", "03"]);
  assert.deepEqual(batch(entries, "accept").names, ["01", "02"]);
  assert.deepEqual(batch(entries, "discard").names, [
    "01",
    "02",
    "03",
    "04",
    "05",
  ]);
});

test("review follows the selected file across arrivals and advances to an adjacent suggestion after removal", () => {
  assert.equal(reviewPosition(entries), 0);
  assert.equal(reviewPosition(entries.slice(1), stale.name), 1);
  assert.equal(reviewPosition([edit, duplicate], stale.name), 1);
  assert.equal(reviewPosition([edit, addition], stale.name), 1);
});

test("label reviews are searchable without exposing custom text and never bulk accepted", () => {
  const design = {
    name: "06",
    design: {
      design: { name: "Grüne Reihe", caption: "Privat" },
      items: [{ field: "text", text: "Sammlername" }],
    },
  };
  const print = {
    name: "07",
    print: { layout: design.design, rows: [fluorit] },
  };
  const pending = [edit, design, print];
  const groups = reviewGroups(pending, "");
  assert.deepEqual(groups.labels, [design, print]);
  assert.deepEqual(groups.warning, []);
  assert.deepEqual(groups.edit, [edit]);
  assert.deepEqual(groups.new, []);
  assert.deepEqual(reviewGroups(pending, "grune").labels, [design, print]);
  assert.deepEqual(reviewGroups(pending, "reihe fluorit A1").all, [print]);
  for (const word of ["Privat", "Sammlername", "1998"])
    assert.deepEqual(reviewGroups(pending, word).all, []);
  assert.deepEqual(batch(pending, "accept").names, ["01"]);
  assert.deepEqual(batch(pending, "discard").names, ["01", "06", "07"]);
});
