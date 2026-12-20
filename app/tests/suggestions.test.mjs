import assert from "node:assert/strict";
import test from "node:test";
import {
  contextFor,
  currentEntry,
  rankSuggestions,
} from "../src/suggestions.ts";

const defaults = {
  code: "",
  mineral: "",
  place: "",
  companions: "",
  form: "",
  source: "",
  kind: "Eigenfund",
  year: "2026",
};

test("the first field ignores its own text and form presets", () => {
  const values = { ...defaults, place: "Berg" };
  const ctx = contextFor("place", values, defaults);
  assert.ok(Object.values(ctx).every((s) => s === ""));
  const ranked = rankSuggestions([
    ["Zell", 0, 0],
    ["Berg 10", 0, 0],
    ["Ägypten", 0, 0],
    ["Berg 2", 0, 0],
  ]);
  assert.deepEqual(
    ranked.map(([name]) => name),
    ["Ägypten", "Berg 2", "Berg 10", "Zell"],
  );
});

test("context uses other entries in either direction and recognizes catalog prefixes", () => {
  const fields = {
    ...defaults,
    code: " AV-Fluorit-1-2-3 ",
    mineral: " Fluorit ",
    place: "Arvigo",
    kind: "Kauf",
  };
  const mineral = contextFor("mineral", fields, defaults);
  assert.equal(mineral.codePrefix, "AV-Fluorit-");
  assert.equal(mineral.place, "Arvigo");
  assert.equal(mineral.kind, "Kauf");
  assert.equal(mineral.mineral, "");
  const place = contextFor("place", { ...fields, code: "Mz-31" });
  assert.equal(place.codePrefix, "");
  assert.equal(place.mineral, "Fluorit");
  assert.equal(place.year, "2026");
  assert.equal(place.place, "");
});

test("agreement precedes frequency, common values precede rare ones and ties are alphabetical", () => {
  const rows = [
    ["A", 0, 0],
    ["B", 2, 3],
    ["C", 3, 1],
    ["D", 2, 5],
    ["E", 2, 3],
  ];
  assert.deepEqual(
    rankSuggestions(rows).map(([name]) => name),
    ["C", "D", "B", "E", "A"],
  );
});

test("selecting a companion keeps previous entries, but a place is replaced as a whole", () => {
  const last = currentEntry("companions", "Pyrit; Quarz, Flourit");
  assert.equal(last.text, "Flourit");
  assert.ok(last.entered.has("quarz"));
  assert.equal(last.replace("Fluorit"), "Pyrit; Quarz, Fluorit");
  assert.equal(
    currentEntry("companions", "Pyrit,").replace("Calcit"),
    "Pyrit, Calcit",
  );
  assert.equal(
    currentEntry("place", "Grube Clara, Wolfah").replace(
      "Grube Clara, Wolfach",
    ),
    "Grube Clara, Wolfach",
  );
});

test("metadata supplies the alphabetic remainder without duplicating ranked matches", () => {
  const known = new Map([
    ["Berlin", 300],
    ["Aachen", 1],
    ["Zürich", 2],
  ]);
  const rows = rankSuggestions([["Zürich", 2, 1]], known);
  assert.deepEqual(rows, [
    ["Zürich", 2, 1],
    ["Aachen", 0, 0],
    ["Berlin", 0, 0],
  ]);
});
