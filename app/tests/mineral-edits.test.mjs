import assert from "node:assert/strict";
import test from "node:test";
import { allFields } from "../src/factFields.ts";
import { setLanguage } from "../src/i18n.ts";
import { affectedMinerals, resolveMineral } from "../src/mineralEdits.ts";
import { mineralInfo, mineralReference } from "../src/mineralInfo.ts";
import { mineralDraft } from "../src/mineralDraft.ts";

function edit(name, values) {
  return { name, values, note: "Private Quelle" };
}

const counts = [
  ["Titanit", 2],
  ["Sphen", 3],
  ["Titanite", 1],
  ["Quarz", 4],
];

test("a species edit follows the ID across synonyms and languages, leaving the catalogue intact", () => {
  const edits = {
    Q377280: edit("Früherer Name", { density: "3,42", system: "kubisch" }),
  };
  const stock = mineralReference("Titanit", {});
  assert.deepEqual(affectedMinerals(counts, edits, stock.key), {
    count: 6,
    names: ["Titanit", "Sphen", "Titanite"],
  });
  for (const name of ["Titanit", " Sphen ", "Titanite"]) {
    const info = mineralInfo(name, allFields, edits);
    assert.equal(info.name, "Titanit");
    assert.equal(info.edit.note, "Private Quelle");
    assert.deepEqual(info.base, stock.base);
    assert.deepEqual(info.values, { ...stock.base, ...edits.Q377280.values });
  }
  assert.equal(mineralInfo("Quarz", allFields, edits).edit, undefined);
  assert.deepEqual(mineralReference("Titanit", {}), stock);
  setLanguage("en");
  try {
    assert.deepEqual(
      mineralInfo("Sphen", ["density", "system"], edits)
        .groups.flat()
        .map((row) => row.value),
      ["cubic", "3.42 g/cm³"],
    );
  } finally {
    setLanguage("de");
  }
});

test("handbook density, group numbers and derived chemistry use the effective properties", () => {
  const edits = {
    Q50769: edit("Pyrit", { density: "5,01", formula: "SiO₂" }),
    Q13089: edit("Arsenoklasit", { lapis: "VII/B.11-010" }),
  };
  const info = mineralInfo("Pyrit", ["density", "mass", "composition"], edits);
  assert.equal(info.base.density, "5,018");
  assert.equal(info.groups[0][0].value, "5,01 g/cm³");
  assert.deepEqual(
    info.chemistry,
    mineralInfo("Quarz", ["composition"]).chemistry,
  );
  edits.Q50769.values.formula = "nicht bestimmbar";
  assert.equal(mineralInfo("Pyrit", allFields, edits).chemistry, undefined);
  assert.deepEqual(
    mineralInfo("Arsenoklasit", ["lapis"], edits).groups.flat(),
    [{ field: "lapis", label: "Lapis-Systematik", value: "VII/B.11-010" }],
  );
  assert.equal(
    mineralInfo("Arsenoklasit", ["lapis"]).groups[0][0].label,
    "Lapis-Gruppe",
  );
});

test("ambiguous and unknown names are isolated even when their spelling is normalized", () => {
  const edits = {
    "name:fluorapophyllit": edit("Fluorapophyllit", { mohs: "4,5" }),
    "name:fadenquarz": edit("Fadenquarz", { formula: "SiO₂" }),
  };
  const local = mineralInfo(" FLUORAPOPHYLLIT ", allFields, edits);
  assert.equal(local.entry, undefined);
  assert.equal(local.matches.length, 4);
  assert.deepEqual(
    local.groups.flat().map((row) => row.value),
    ["4,5"],
  );
  for (const candidate of local.matches) {
    assert.equal(resolveMineral(candidate.name, edits).edit, undefined);
  }
  assert.equal(mineralInfo("Fadenquarz", allFields), undefined);
  assert.equal(mineralInfo("fadenquarz", allFields, edits).chemistry.atoms, 3);
  assert.equal(resolveMineral("Quarz", edits).edit, undefined);
  assert.equal(resolveMineral("Kobaltocalcit").key, "Q5775713");
});

test("new catalogue hits need explicit reassignment and retired IDs remain editable", () => {
  const edits = {
    "name:titanit": edit("Titanit", { mohs: "6" }),
    Q377280: edit("Titanit", { mohs: "5" }),
    Q999999999: edit("Sphen", { mohs: "4" }),
  };
  const pending = resolveMineral("Titanit", edits);
  assert.equal(pending.key, "name:titanit");
  assert.equal(pending.values.mohs, "6");
  assert.equal(pending.matches[0].id, "Q377280");
  assert.equal(resolveMineral("Sphen", edits).values.mohs, "5");
  assert.equal(affectedMinerals(counts, edits, "Q377280").count, 4);
  assert.equal(
    affectedMinerals(counts, edits, "Q377280", pending.key).count,
    6,
  );
  assert.equal(affectedMinerals(counts, edits, "Q999999999").count, 0);
  assert.equal(mineralReference("Sphen", edits, "Q999999999").values.mohs, "4");
});

test("only touched values change, even after the catalogue catches up with a saved value", () => {
  const base = { density: "3,42", mohs: "5,5" };
  const previous = Object.freeze({ density: "3,42", lapis: "Test" });
  assert.equal(mineralDraft(base, previous, {}).changed, false);
  const updated = mineralDraft(base, previous, {
    mohs: " 5.5 - 6 ",
    lapis: "  ",
  });
  assert.deepEqual(updated.values, { density: "3,42", mohs: "5,5–6" });
  assert.equal(updated.changed, true);
  const reset = mineralDraft(base, updated.values, {
    density: "3.42",
    mohs: "",
  });
  assert.equal(reset.hasValues, false);
  assert.deepEqual(reset.errors, {});
  assert.deepEqual(mineralDraft(base, {}, { mohs: "5.5" }).values, {});
});

test("invalid ranges and oversized inputs block saving", () => {
  for (const mohs of [
    "0",
    "0,5",
    "10.1",
    "3–2",
    "3..5",
    "-1",
    "1–2–3",
    "NaN",
  ]) {
    assert.ok(mineralDraft({}, {}, { mohs }).errors.mohs, mohs);
  }
  for (const density of ["0", "5-3", "1,5 g", "2,3.4"]) {
    assert.ok(mineralDraft({}, {}, { density }).errors.density, density);
  }
  const input = { formula: "x".repeat(513), strunz: "x".repeat(101) };
  assert.deepEqual(Object.keys(mineralDraft({}, {}, input).errors), [
    "formula",
    "strunz",
  ]);
  assert.deepEqual(
    mineralDraft({}, {}, { mohs: "1–10", density: "0.5 – 12,5" }).errors,
    {},
  );
});
