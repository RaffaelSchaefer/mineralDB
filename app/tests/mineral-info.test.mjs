import assert from "node:assert/strict";
import test from "node:test";
import {
  allFields,
  defaultFields,
  fieldGroups,
  readFields,
} from "../src/factFields.ts";
import { mineralInfo } from "../src/mineralInfo.ts";
import { patterns } from "../src/mineralPatterns.ts";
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
    assert.ok(!Object.values(info.diagrams).some(Boolean));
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
    ["Amethyst", ["lapis", "reflectance"]],
    ["Gips", ["diffraction"]],
  ]) {
    const info = mineralInfo(name, fields);
    assert.equal(info.groups.length, 0);
    assert.ok(!Object.values(info.diagrams).some(Boolean));
  }
  const quartz = mineralInfo("Quarz", defaultFields);
  assert.equal(quartz.diagrams.diffraction, true);
  assert.equal(quartz.diagrams.reflectance, false);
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
  assert.deepEqual(info.diagrams, {
    composition: true,
    reflectance: true,
    diffraction: true,
  });
  assert.equal(info.pattern.reflection[8], 54.6);
  assert.deepEqual(info.pattern.lines[0], [1.6332, 100]);
});

test("measured diagrams cover complete axes and seven distinct indexed reference lines", () => {
  for (const [id, pattern] of Object.entries(patterns)) {
    assert.ok(ids.has(id));
    assert.match(pattern.source, /^[a-z]+$/);
    if (pattern.reflection) {
      assert.equal(pattern.reflection.length, 16);
      assert.ok(pattern.reflection.every((v) => v >= 0 && v <= 100));
    }
    assert.equal(pattern.lines.length, 7);
    assert.equal(new Set(pattern.lines.map(([d]) => d)).size, 7);
    assert.ok(pattern.lines.some(([, v]) => v === 100));
    assert.ok(pattern.lines.every(([d, v]) => d > 0 && v > 0 && v <= 100));
  }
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
