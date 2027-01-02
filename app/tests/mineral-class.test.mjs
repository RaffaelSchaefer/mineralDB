import assert from "node:assert/strict";
import test from "node:test";
import data from "../src/classifications.json" with { type: "json" };
import {
  classificationHint,
  defaultFields,
  editableFields,
  readFields,
} from "../src/factFields.ts";
import { setLanguage } from "../src/i18n.ts";
import { localSpecimen } from "../src/labels/specimen.ts";
import { mineralClassName } from "../src/mineralClass.ts";
import { mineralDraft } from "../src/mineralDraft.ts";
import { mineralInfo } from "../src/mineralInfo.ts";

const fields = ["lapis", "strunz", "dana", "mineralClass"];

function rows(name, selected = fields, edits) {
  return mineralInfo(name, selected, edits).groups.flat();
}

test("class names are an opt-in device preference, never a separate mineral value", () => {
  assert.ok(!defaultFields.includes("mineralClass"));
  assert.ok(!editableFields.includes("mineralClass"));
  assert.deepEqual(readFields(["strunz"]), ["strunz"]);
  assert.deepEqual(readFields(["mineralClass", "strunz", "mineralClass"]), [
    "strunz",
    "mineralClass",
  ]);
  assert.deepEqual(rows("Gold", ["mineralClass"]), []);
  assert.ok(classificationHint(["mineralClass"]));
  assert.equal(classificationHint(["dana", "mineralClass"]), undefined);
  assert.deepEqual(rows("Gold", ["strunz"]), [
    { field: "strunz", label: "Strunz 9", value: "1.AA.05" },
  ]);
  assert.deepEqual(rows("Gold", ["strunz", "mineralClass"]), [
    {
      field: "strunz",
      label: "Strunz 9",
      value: "1.AA.05",
      mineralClass: "Elemente",
    },
  ]);
});

test("quartz has independent German and English classes alongside the original codes and crystal class", (t) => {
  t.after(() => setLanguage("de"));
  for (const [language, lapis, strunz, dana, crystal] of [
    ["de", "Oxide und Hydroxide", "Oxide", "Gerüstsilikate", "Kristallklasse"],
    [
      "en",
      "Oxides and hydroxides",
      "Oxides",
      "Tectosilicates",
      "Crystal class",
    ],
  ]) {
    setLanguage(language);
    const list = rows("Quarz", [...fields, "point"]);
    assert.deepEqual(
      list
        .slice(0, 3)
        .map(({ field, value, mineralClass }) => [field, value, mineralClass]),
      [
        ["lapis", "IV/D.01-010", lapis],
        ["strunz", "4.DA.05", strunz],
        ["dana", "75.01.03.01", dana],
      ],
    );
    assert.equal(list[3].label, crystal);
    assert.deepEqual(list.slice(3), rows("Quarz", ["point"]));
  }
});

test("a custom code overrides the group and restoring it uses the catalogue again", () => {
  const name = "Arsenoklasit";
  const selected = ["lapis", "mineralClass"];
  const catalogue = mineralInfo(name, selected);
  const own = { lapis: "I/A.01-040", strunz: "1.AA.05" };
  const edits = { [catalogue.key]: { name, values: own, note: "" } };
  assert.deepEqual(rows(name, selected, edits), [
    {
      field: "lapis",
      label: "Lapis-Systematik",
      value: own.lapis,
      mineralClass: "Elemente",
    },
  ]);
  assert.equal(
    localSpecimen({ mineral: name }, undefined, edits).lapis,
    own.lapis,
  );
  const reset = mineralDraft(catalogue.base, own, {
    lapis: catalogue.base.lapis,
  });
  assert.deepEqual(reset.values, { strunz: own.strunz });
  edits[catalogue.key].values = reset.values;
  assert.deepEqual(rows(name, selected, edits), [
    {
      field: "lapis",
      label: "Lapis-Gruppe",
      value: "VII/B.11",
      mineralClass: "Phosphate, Arsenate und Vanadate",
    },
  ]);
});

test("edits use their own notation without changing identifiers or guessing from catalogue data", () => {
  const values = Object.freeze({
    lapis: "VIII/H.27",
    strunz: "09.ED.15",
    dana: "16b.2.1.1",
  });
  const edits = { Q43010: { name: "Quarz", values, note: "" } };
  const info = mineralInfo("Quartz", fields, edits);
  assert.deepEqual(
    info.groups.flat().map((row) => row.mineralClass),
    ["Silikate", "Silikate und Germanate", "Carbonate"],
  );
  assert.equal(info.values.dana, values.dana);
  assert.equal(
    localSpecimen({ mineral: "Quarz" }, undefined, edits).strunz,
    values.strunz,
  );
  assert.equal(rows("Quarz")[2].mineralClass, "Gerüstsilikate");

  const ambiguous = {
    lapis: "IV/D.01 oder I/A.01",
    strunz: "4.DA.05 / 9.ED.15",
    dana: "75.01.03.01?",
  };
  edits.Q43010.values = ambiguous;
  assert.deepEqual(
    rows("Quarz", fields, edits),
    rows("Quarz", fields.slice(0, 3), edits),
  );
  assert.deepEqual(rows("Amethyst"), []);
  assert.equal(mineralInfo("Fluorapophyllit", fields), undefined);
  const local = {
    "name:fluorapophyllit": {
      name: "Fluorapophyllit",
      values: { strunz: "6.AC.65" },
      note: "",
    },
  };
  assert.deepEqual(rows("Fluorapophyllit", fields, local), [
    {
      field: "strunz",
      label: "Strunz 9",
      value: "6.AC.65",
      mineralClass: "Borate",
    },
  ]);
});

test("unknown, incomplete and multiple codes have no inferred class", () => {
  for (const [system, codes] of [
    ["lapis", ["X/A.01", "IIII/B.11", "I/A.", "I/A.01-040; IV/D.01"]],
    ["strunz", ["", "11.AA.10", "4.DA", "1.AA.05–4.DA.05", "1.AA.05 (alt)"]],
    [
      "dana",
      [
        "00.01.01.01",
        "79.01.01.01",
        "16c.02.01.01",
        "75.01",
        "01.01.01.01 / 02.01.01.01",
      ],
    ],
  ]) {
    for (const code of codes)
      assert.equal(mineralClassName(system, code), undefined, code);
  }
  assert.equal(
    mineralClassName("strunz", "10.CA.20"),
    "Organische Verbindungen",
  );
  assert.equal(
    mineralClassName("lapis", "IX/A.02-060"),
    "Organische Verbindungen",
  );
});

test("Dana 8 distinguishes chemical families, lettered divisions and silicate structures", () => {
  for (const [division, expected] of [
    ["08", "Oxide und Hydroxide"],
    ["09", "Halogenide"],
    ["16a", "Carbonate"],
    ["16b", "Carbonate"],
    ["20", "Nitrate"],
    ["21", "Iodate"],
    ["24", "Borate"],
    ["32", "Sulfate"],
    ["33", "Selenate und Tellurate"],
    ["34", "Selenite, Tellurite und Sulfite"],
    ["35", "Chromate"],
    ["43", "Phosphate, Arsenate und Vanadate"],
    ["44", "Antimonate"],
    ["47", "Vanadium-Oxysalze"],
    ["49", "Molybdate und Wolframate"],
    ["50", "Organische Minerale"],
    ["54", "Inselsilikate"],
    ["55", "Gruppensilikate"],
    ["59", "Ringsilikate"],
    ["65", "Ketten- und Bandsilikate"],
    ["71", "Schichtsilikate"],
    ["74", "Schichtsilikate"],
    ["77", "Gerüstsilikate"],
    ["78", "Unklassifizierte Silikate"],
  ]) {
    assert.equal(
      mineralClassName("dana", division + ".01.01.01"),
      expected,
      division,
    );
  }
});

test("all bundled identifiers and Lapis groups have an offline class", () => {
  for (const entry of Object.values(data.entries)) {
    for (const [key, code] of Object.entries(entry)) {
      const field = key === "lapisGroup" ? "lapis" : key;
      assert.ok(mineralClassName(field, code), code);
    }
  }
});
