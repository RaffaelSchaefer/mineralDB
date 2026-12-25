import assert from "node:assert/strict";
import test from "node:test";
import { setLanguage } from "../src/i18n.ts";
import {
  measurementWarning,
  priceCents,
  priceInput,
} from "../src/measurements.ts";

test("the editor displays local decimal separators and preserves cents", (context) => {
  context.after(() => setLanguage("de"));
  for (const [language, formatted] of [
    ["de", "1234,50"],
    ["en", "1234.50"],
  ]) {
    setLanguage(language);
    assert.equal(priceInput(123450), formatted);
    assert.equal(priceInput(null), "");
    for (const value of ["1234,5", " 1234.50 ", formatted]) {
      assert.equal(priceCents(value), 123450);
    }
    for (const cents of [0, 1, 29, 100, 99999999999999]) {
      assert.equal(priceCents(priceInput(cents)), cents);
    }
  }
  assert.equal(priceCents(" "), null);
  for (const value of [
    "1,234",
    "1.234",
    "3,4.5",
    "-1",
    "€2",
    "1e2",
    "1111111111111",
  ]) {
    assert.equal(priceCents(value), undefined, value);
  }
});

test("changing language updates measurement warnings without changing the source text", (context) => {
  context.after(() => setLanguage("de"));
  setLanguage("en");
  assert.match(
    measurementWarning("30,1 cm"),
    /measurement 30\.1 cm is unusual/,
  );
  assert.equal(measurementWarning("Year 2020,29 mm x 29 mm"), undefined);
  setLanguage("de");
  assert.match(measurementWarning("30.1 cm"), /Maß 30,1 cm/);
});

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
