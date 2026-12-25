import assert from "node:assert/strict";
import test from "node:test";
import catalog from "../src/minerals.json" with { type: "json" };
import data from "../src/classifications.json" with { type: "json" };
import revisions from "../scripts/classifications.revisions.json" with { type: "json" };

const { entries } = data;

test("Pyrit keeps the complete subgroup and zero-padded species identifiers", () => {
  assert.deepEqual(entries.Q50769, {
    lapis: "II/D.17-030",
    strunz: "2.EB.05a",
    dana: "02.12.01.01",
  });
  assert.equal(entries.Q108212.dana, "16a.02.01.01");
});

test("native elemental minerals use their own identifiers and article revisions", () => {
  for (const [id, serial, dana] of [
    ["Q1057174", "020", "02"], // Silber
    ["Q583353", "010", "03"], // Kupfer
    ["Q898406", "040", "01"], // Gold
  ]) {
    assert.deepEqual(entries[id], {
      lapis: "I/A.01-" + serial,
      strunz: "1.AA.05",
      dana: "01.01.01." + dana,
    });
    assert.ok(revisions.articles[id] > 0);
  }
});

test("a Lapis group alone never generates a species number", () => {
  assert.equal(entries.Q13089.lapisGroup, "VII/B.11"); // Arsenoklasit
  assert.equal(entries.Q13089.lapis, undefined);
  assert.equal(entries.Q79058?.lapis, undefined); // Amethyst inherits no quartz code.
});

test("only catalogued Q-IDs with complete, unambiguous codes enter the offline index", () => {
  const valid = {
    lapis: /^[IVX]+\/[A-Z]\.\d{2}-\d{3}$/,
    lapisGroup: /^[IVX]+\/[A-Z]\.\d{2}$/,
    strunz: /^(?:[1-9]|10)\.[A-Z]{2}\.\d{2}[a-z]?$/,
    dana: /^\d{2}[a-z]?(?:\.\d{2}[a-z]?){3}$/,
  };
  const ids = new Set(catalog.entries.map((entry) => entry.id));
  const lapis = new Set();
  assert.match(data.date, /^\d{4}-\d{2}-\d{2}$/);
  assert.ok(Object.keys(entries).length > 5000);
  for (const [id, values] of Object.entries(entries)) {
    assert.ok(ids.has(id), id);
    assert.ok(Object.keys(values).length > 0, id);
    for (const [scheme, code] of Object.entries(values)) {
      assert.match(code, valid[scheme], id);
    }
    if (values.lapis) {
      assert.ok(revisions.articles[id] > 0, id);
      assert.equal(values.lapisGroup, undefined, id);
      assert.ok(!lapis.has(values.lapis), id);
      lapis.add(values.lapis);
    }
  }
  assert.ok(lapis.size > 1700);
});
