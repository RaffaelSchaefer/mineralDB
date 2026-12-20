import assert from "node:assert/strict";
import test from "node:test";
import { correction } from "../src/spelling.ts";

test("known names, short prefixes and unrelated values stay unchanged", () => {
  const names = ["Quarz", "Quarzit", "Fluorit", "Müller", "Gold"];
  for (const text of [
    "",
    "Gol",
    "Quar",
    "Quarzi",
    "Fluori",
    "  MÜLLER ",
    "Baryt",
  ]) {
    assert.equal(correction(text, names), undefined, text);
  }
  assert.equal(correction("Quarz", ["Quark", "Quarz"]), undefined);
  assert.equal(correction("Grube 23", ["Grube 24"]), undefined);
  assert.equal(correction("a".repeat(1_000), ["a".repeat(999)]), undefined);
});

test("suggests the stored spelling for typing errors and German sound variants", () => {
  for (const [text, name] of [
    ["Flourit", "Fluorit"],
    ["fluort", "Fluorit"],
    ["Fluoritt", "Fluorit"],
    ["Hamatit", "Hämatit"],
    ["Kalzit", "Calcit"],
    ["Kwarts", "Quarz"],
    ["Fosfat", "Phosphat"],
    ["Weissmuehle", "Weißmühle"],
    ["Grube Klera, Wolfach", "Grube Clara, Wolfach"],
  ]) {
    assert.equal(correction(text, [name]), name, text);
  }
});

test("prefers fewer edits, using collection order for equally close names", () => {
  assert.equal(
    correction("Menzenshwand", ["Menzenshwendt", "Menzenschwand"]),
    "Menzenschwand",
  );
  assert.equal(correction("Quars", ["Quarz", "Quark"]), "Quarz");
  assert.equal(correction("Quars", ["Quark", "Quarz"]), "Quark");
});
