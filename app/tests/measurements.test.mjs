import assert from "node:assert/strict";
import test from "node:test";
import { measurementWarning } from "../src/measurements.ts";

test("warns about the unusual axis and preserves its unit", () => {
  for (const [form, value] of [
    ["Eisenkiesel, 86 mm x 651 mm", "651 mm"],
    ["54 mm × 34 cm", "34 cm"],
    ["16 mm x 14 m", "14 m"],
    ["75 x 38 cm", "75 cm"],
    ["5X30.1X2CM", "30,1 cm"],
    ["Zwilling (3,1 cm), zweite Stufe 350mm", "350 mm"],
    ["0 × 22 mm", "0 mm"],
    ["−3,5 cm", "−3,5 cm"],
  ]) {
    assert.ok(measurementWarning(form)?.includes(value), form);
  }
});

test("ordinary specimens and tiny crystals need no warning", () => {
  for (const form of [
    "Kristalle bis 0,1 mm",
    "4 x 3 x 0,4 cm in Trachyt",
    "Druse mit Einschlüssen, 285 mm x 275 mm",
    "30 cm × 25 cm × 200 mm",
    "1.5 cm x 15 mm",
    "0,25 m × 12 cm",
  ]) {
    assert.equal(measurementWarning(form), undefined, form);
  }
});

test("ignores unrelated numbers and incomplete or ambiguous units", () => {
  for (const form of [
    "",
    "Fundjahr 2020, 29 mm x 29 mm, 5,8 g",
    "Fundjahr 2020,29 mm x 29 mm 5,8 g",
    "Irisachat, oval, 70 mm x 56 mm x 1 -2 mm",
    "Q-Quarz-5-1-2945 in 1200 m Höhe",
    "350 x 620",
    "500 mg, 1000 µm, 500 mm², 500 cm³, 500 Millionen Jahre",
    "unter 0 °C",
  ]) {
    assert.equal(measurementWarning(form), undefined, form);
  }
});
