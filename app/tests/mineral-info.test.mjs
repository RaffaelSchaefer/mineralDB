import assert from "node:assert/strict";
import test from "node:test";
import {
  allFields,
  defaultFields,
  fieldGroups,
  readFields,
} from "../src/factFields.ts";
import { mineralInfo } from "../src/mineralInfo.ts";
import { handbook } from "../src/handbook.ts";
import catalog from "../src/minerals.json" with { type: "json" };
import properties from "../src/properties.json" with { type: "json" };

const ids = new Set(catalog.entries.map(({ id }) => id));

test("the picker lists each preference once and distinguishes an empty choice from invalid or missing preferences", () => {
  assert.deepEqual(
    fieldGroups.flatMap(([, fields]) => fields).sort(),
    [...allFields].sort(),
  );
  assert.deepEqual(readFields(defaultFields), defaultFields);
  assert.deepEqual(readFields([]), []);
  assert.deepEqual(readFields(["retired"]), []);
  for (const invalid of [
    undefined,
    "mohs",
    { formula: true },
    [null, 5, "invalid"],
  ])
    assert.deepEqual(readFields(invalid), defaultFields);
  assert.deepEqual(readFields(["mohs", "formula", "mohs", "invalid"]), [
    "formula",
    "mohs",
  ]);
});

test("one choice follows the collector from pyrite to native silver, never modifying a mineral", () => {
  const fields = Object.freeze(["lapis"]);
  for (const [name, value] of [
    ["Pyrit", "II/D.17-030"],
    ["Silber", "I/A.01-020"],
    ["Silber, gediegen", "I/A.01-020"],
  ]) {
    const info = mineralInfo(name, fields);
    assert.deepEqual(info.groups.flat(), [
      { field: "lapis", label: "Lapis-Systematik", value },
    ]);
    assert.equal(info.chemistry, undefined);
  }
  assert.equal(mineralInfo("Silber", ["formula"]).groups[0][0].value, "Ag");
  assert.deepEqual(mineralInfo("Arsenoklasit", fields).groups.flat(), [
    { field: "lapis", label: "Lapis-Gruppe", value: "VII/B.11" },
  ]);
});

test("unavailable values, unknown names and empty selections produce no borrowed data", () => {
  assert.equal(mineralInfo("Pyrit mit Calcit", allFields), undefined);
  assert.equal(mineralInfo("", allFields), undefined);
  for (const [name, fields] of [
    ["Pyrit", []],
    ["Amethyst", ["lapis"]],
    ["Smaragd", ["composition"]],
  ]) {
    const info = mineralInfo(name, fields);
    assert.equal(info.groups.length, 0);
    assert.equal(info.chemistry, undefined);
  }
  const quartz = mineralInfo("Quarz", defaultFields);
  assert.equal(quartz.chemistry.atoms, 3);
});

test("Pyrit combines independent reference data and calculations, including when formula display is off", () => {
  const info = mineralInfo(
    "Pyrit",
    allFields.filter((field) => field !== "formula"),
  );
  const values = Object.fromEntries(
    info.groups.flat().map(({ field, value }) => [field, value]),
  );
  assert.equal(values.formula, undefined);
  assert.equal(values.atoms, "3");
  assert.equal(values.mass, "119,965 u");
  assert.equal(values.spaceGroup, "Nr. 205");
  assert.equal(values.z, "4");
  assert.equal(values.lustre, "Metallglanz");
  assert.equal(values.symbol, "Py");
  assert.equal(values.density, "5,018 g/cm³");
  assert.equal(info.chemistry.elements.length, 2);
  assert.equal(info.book.source, "pyrite");
});

test("handbook entries retain their density, unit cell and source for catalogued species", () => {
  for (const [id, entry] of Object.entries(handbook)) {
    assert.ok(ids.has(id));
    assert.match(entry.source, /^[a-z]+$/);
    assert.match(entry.density, /^\d/);
    assert.match(entry.cell, /^a = .* Å$/);
    assert.match(entry.z, /^\d+$/);
  }
  assert.equal(
    mineralInfo("Silber", ["lustre"]).groups[0][0].value,
    "Metallglanz",
  );
});

test("additional offline data refers to catalogued species and traces optical values back to their article", () => {
  assert.ok(Object.keys(properties.entries).length > 6000);
  for (const [id, row] of Object.entries(properties.entries)) {
    assert.ok(ids.has(id), id);
    for (const [key, value] of Object.entries(row)) {
      if (key === "revision") continue;
      assert.ok(allFields.includes(key), key);
      assert.doesNotMatch(value, /https?:|[<>{}]|\[\[|\]\]|^Q\d+$/u, id);
      if (
        ["color", "streak", "lustre", "transparency", "cell", "z"].includes(key)
      )
        assert.ok(Number.isInteger(row.revision) && row.revision > 0, id);
    }
  }
});
