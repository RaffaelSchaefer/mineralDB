import assert from "node:assert/strict";
import test from "node:test";
import { composition } from "../src/composition.ts";
import data from "../src/minerals.json" with { type: "json" };

function close(actual, expected) {
  assert.ok(Math.abs(actual - expected) < 1e-8, `${actual} ≠ ${expected}`);
}

function counts(formula) {
  const result = composition(formula);
  assert.ok(result, formula);
  return Object.fromEntries(
    result.elements.map(({ symbol, count }) => [symbol, count]),
  );
}

test("pyrite distinguishes mass percentages from atom percentages", () => {
  const pyrite = composition("FeS₂");
  assert.deepEqual(composition("FeS2"), pyrite);
  close(pyrite.mass, 119.965);
  assert.equal(pyrite.atoms, 3);
  const [iron, sulfur] = pyrite.elements;
  assert.equal(iron.name, "Eisen");
  assert.equal(sulfur.name, "Schwefel");
  close(iron.massPercent, 46.5510773976);
  close(sulfur.massPercent, 53.4489226024);
  close(iron.atomPercent, 100 / 3);
  close(sulfur.atomPercent, 200 / 3);
});

test("native silver and common mineral formulas use standard atomic weights", () => {
  assert.deepEqual(composition("Ag"), {
    mass: 107.8682,
    atoms: 1,
    elements: [
      {
        symbol: "Ag",
        name: "Silber",
        count: 1,
        massPercent: 100,
        atomPercent: 100,
      },
    ],
  });
  close(composition("SiO₂").mass, 60.083);
  close(composition("CaCO₃").mass, 100.086);
  close(composition("CaF₂").mass, 78.074806324);
  close(composition("NaCl").mass, 58.43976928);
  assert.deepEqual(counts("CaMg(CO₃)₂"), { Ca: 1, Mg: 1, C: 2, O: 6 });
});

test("groups, nested brackets and hydrate coefficients multiply whole components", () => {
  assert.deepEqual(counts("Cu₃(CO₃)₂(OH)₂"), { Cu: 3, C: 2, O: 8, H: 2 });
  assert.deepEqual(counts("{Ca₂}{Al₂Fe³⁺}(Si₂O₇)(SiO₄)O(OH)"), {
    Ca: 2,
    Al: 2,
    Fe: 1,
    Si: 3,
    O: 13,
    H: 1,
  });
  assert.deepEqual(counts("Mg₆Al₃(OH)₁₈[Na(H₂O)₆][SO₄]₂·6H₂O"), {
    Mg: 6,
    Al: 3,
    O: 38,
    H: 42,
    Na: 1,
    S: 2,
  });
  for (const formula of ["CaSO₄·2H₂O", "CaSO4 * 2H2O", " CaSO₄⋅₂H₂O "]) {
    assert.deepEqual(counts(formula), { Ca: 1, S: 1, O: 6, H: 4 });
    close(composition(formula).mass, 172.164);
  }
  assert.deepEqual(counts("3Al₂O₃·2SiO₂"), { Al: 6, O: 13, Si: 2 });
});

test("explicit ionic charges never become extra atoms", () => {
  assert.deepEqual(composition("Fe²⁺Fe³⁺₂O₄"), composition("Fe₃O₄"));
  assert.deepEqual(composition("Fe²⁺Fe₂³⁺O₄"), composition("Fe₃O₄"));
  assert.deepEqual(counts("Na⁺Cl⁻"), { Na: 1, Cl: 1 });
  assert.deepEqual(counts("K₄[Fe(CN)₆]⁴⁻"), { K: 4, Fe: 1, C: 6, N: 6 });
  assert.deepEqual(counts("Cu¹⁺₂Cu²⁺₂O₃"), { Cu: 4, O: 3 });
});

test("fixed fractional occupancies and hemihydrates retain their formula unit", () => {
  assert.deepEqual(counts("CaSO₄·0.5H₂O"), { Ca: 1, S: 1, O: 4.5, H: 1 });
  assert.equal(composition("CaSO₄·0.5H₂O").atoms, 7.5);
  assert.deepEqual(counts("Ag₁.₁Hg₀.₉"), { Ag: 1.1, Hg: 0.9 });
  assert.deepEqual(counts("Fe₀.₁(Fe₀.₁O)₂"), { Fe: 0.3, O: 2 });
});

test("incomplete, variable or ambiguous formulas never produce partial results", () => {
  for (const formula of [
    undefined,
    "",
    "  ",
    "SiO₂·nH₂O",
    "Ca(UO₂)₂(PO₄)₂·(10-12)H₂O",
    "Fe₁₋ₓS",
    "(Mg,Fe)₂SiO₄",
    "Na(Ca,☐)O",
    "Au·Ag",
    "Ca₃REE",
    "XxO₂",
    "Tc",
    "¹³C",
    "Fe2+",
    "Te₄⁺O₂",
    "Fe³O",
    "Fe²⁺³⁺O",
    "CuSO4.5H2O",
    "Ca₀O",
    "H02O",
    "O₂·",
    "O₂··H₂O",
    "O₂·3",
    "H₂O?",
    "Cu()₂",
    "Fe[OH)",
    "[Ca(OH)₂",
    "MgO)",
    "O₂".repeat(300),
    "H9999999999999999",
    "(".repeat(32) + "O" + ")".repeat(32),
  ]) {
    assert.equal(composition(formula), undefined, formula);
  }
});

test("catalogue compositions conserve counts and both percentage totals", () => {
  let calculated = 0;
  for (const { formula } of data.entries) {
    const result = composition(formula);
    if (!result) continue;
    calculated++;
    const { elements, mass, atoms } = result;
    assert.ok(Number.isFinite(mass) && mass > 0, formula);
    assert.equal(new Set(elements.map((e) => e.symbol)).size, elements.length);
    for (const element of elements) {
      assert.ok(element.name && element.count > 0, formula);
      for (const pct of [element.atomPercent, element.massPercent])
        assert.ok(pct > 0 && pct <= 100, formula);
    }
    close(
      elements.reduce((sum, e) => sum + e.count, 0),
      atoms,
    );
    close(
      elements.reduce((sum, e) => sum + e.massPercent, 0),
      100,
    );
    close(
      elements.reduce((sum, e) => sum + e.atomPercent, 0),
      100,
    );
  }
  assert.ok(calculated > 4000, String(calculated));
});
