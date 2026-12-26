import assert from "node:assert/strict";
import test, { afterEach } from "node:test";
import {
  language,
  locale,
  localizeError,
  setLanguage,
  t,
} from "../src/i18n.ts";
import { defaultPrefs } from "../src/preferences.ts";
import { settingsGroups, tabLabel } from "../src/settingsSearch.ts";
import { tutorialSteps } from "../src/tutorialSteps.ts";
import { mineralInfo } from "../src/mineralInfo.ts";
import { allFields } from "../src/factFields.ts";
import { propertyText } from "../src/propertyText.ts";

afterEach(() => setLanguage("de"));

test("switching display language preserves the search result and tab key in both directions", () => {
  const context = { count: 42, unassigned: 0, mapEnabled: true, mcp: false };
  for (const [id, label, tab] of [
    ["de", "Sprache", "Allgemein"],
    ["en", "Language", "General"],
    ["de", "Sprache", "Allgemein"],
  ]) {
    setLanguage(id);
    assert.equal(language(), id);
    assert.equal(t("Sprache", "Language"), label);
    for (const query of ["Sprache", "Language", "Deutsch", "English"]) {
      const results = settingsGroups(query, "Fotos", context);
      const match = results.find((group) =>
        group.rows.some((row) => row.id === "language"),
      );
      assert.equal(match.tab, "Allgemein");
      assert.equal(tabLabel(match.tab), tab);
      assert.equal(
        match.rows.find((row) => row.id === "language").title,
        label,
      );
    }
    assert.equal(
      settingsGroups("", "Allgemein", context)[0].rows[0].id,
      "language",
    );
  }
});

test("setup tutorial localizes all steps without changing their targets or feature flags", () => {
  const steps = () =>
    tutorialSteps(
      { count: 0, photos: 0 },
      { ...defaultPrefs, mapEnabled: false },
    );
  const german = steps();
  setLanguage("en");
  const english = steps();
  assert.equal(english[0].title, "Your first specimen");
  assert.deepEqual(
    english.map((s) => s.target),
    german.map((s) => s.target),
  );
  assert.ok(
    english.every(
      (step, i) =>
        step.text !== german[i].text && step.title !== german[i].title,
    ),
  );
  assert.ok(!english.some((s) => s.target === "Fundstellenkarte"));
});

test("native errors preserve technical details and can be translated after a switch", () => {
  const message =
    "Die ODS-Datei konnte nicht geöffnet werden.: Bad zip: test.ods";
  assert.equal(localizeError(message), message);
  setLanguage("en");
  assert.equal(
    localizeError(message),
    "Could not open the ODS file: Bad zip: test.ods",
  );
  assert.equal(
    localizeError("Datenbank nicht verfügbar."),
    "Database unavailable.",
  );
  assert.equal(localizeError("test.ods"), "test.ods");
});

test("German and English names resolve offline without overwriting original data or guessing ambiguous aliases", () => {
  for (const [de, en] of [
    ["Quarz", "Quartz"],
    ["Pyrit", "Pyrite"],
    ["Silber", "silver"],
    ["Kupfer", "native copper"],
  ]) {
    const record = mineralInfo(de, allFields);
    assert.ok(record);
    assert.equal(mineralInfo(en, allFields).entry, record.entry);
  }
  assert.equal(mineralInfo("Litharge", allFields), undefined);
});

test("localize reference properties, numbers and element names, leaving formulas and codes intact", () => {
  const row = () =>
    Object.fromEntries(
      mineralInfo("Pyrit", allFields)
        .groups.flat()
        .map(({ field, value }) => [field, value]),
    );
  const de = row();
  assert.equal(locale(), "de-DE");
  assert.equal(de.system, "kubisch");
  setLanguage("en");
  assert.equal(locale(), "en-US");
  const en = row();
  for (const field of ["formula", "lapis", "strunz", "dana"])
    assert.equal(en[field], de[field]);
  assert.equal(en.system, "cubic");
  assert.equal(en.density, "5.018 g/cm³");
  assert.equal(en.spaceGroup, "No. 205");
  assert.equal(en.lustre, "metallic");
  assert.equal(en.imaStatus, "grandfathered");
  assert.equal(propertyText("mohs", "2,5–3"), "2.5–3");
  assert.equal(propertyText("color", "rot bis braun"), "red to brown");
  assert.equal(
    propertyText("color", "rot bis Sonderfarbe"),
    "rot bis Sonderfarbe",
  );
  assert.deepEqual(
    mineralInfo("Pyrite", allFields).chemistry.elements.map((e) => e.name),
    ["Iron", "Sulfur"],
  );
  setLanguage("de");
  assert.deepEqual(row(), de);
});
