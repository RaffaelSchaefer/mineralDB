import assert from "node:assert/strict";
import test from "node:test";
import { collectionColumns } from "../src/collectionColumns.ts";
import { setLanguage } from "../src/i18n.ts";

const weight = {
  id: 21,
  name: "Gewicht",
  kind: "number",
  unit: "g",
  visible: true,
  count: 3,
};

test("hidden fields leave the standard list unchanged", () => {
  const standard = collectionColumns([]);
  assert.equal(standard.style, undefined);
  assert.deepEqual(
    collectionColumns([{ ...weight, visible: false }]),
    standard,
  );
});

test("visible columns stay next to the mineral and retain their sort keys across renames and languages", (context) => {
  context.after(() => setLanguage("de"));
  const note = {
    ...weight,
    id: 22,
    kind: "multiline",
    unit: "",
    name: "Beschreibung",
  };
  const initial = collectionColumns([weight, note]);
  assert.deepEqual(
    initial.columns.map((c) => c.key),
    [
      "code",
      "mineral",
      "custom:21",
      "custom:22",
      "companions",
      "form",
      "place",
      "country",
    ],
  );
  assert.equal(initial.columns[2].label, "Gewicht");
  setLanguage("en");
  const changed = collectionColumns([{ ...weight, name: "Masse" }, note]);
  assert.equal(changed.columns[0].label, "Number");
  assert.equal(changed.columns[2].label, "Masse");
  assert.equal(changed.columns[2].key, initial.columns[2].key);
  assert.equal(changed.columns[3].label, note.name);
  assert.equal(changed.columns[4].label, "Associated minerals");
});
