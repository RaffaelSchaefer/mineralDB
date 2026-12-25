import assert from "node:assert/strict";
import test from "node:test";
import { defaultPrefs } from "../src/preferences.ts";
import { tutorialSteps } from "../src/tutorialSteps.ts";

test("the optional first tour only explains actions available before the first specimen", () => {
  const empty = { count: 0, photos: 0 };
  const tour = tutorialSteps(empty, defaultPrefs);
  assert.deepEqual(
    tour.map((s) => s.target),
    ["add", "Fotos", "Einstellungen"],
  );
  assert.deepEqual(
    tutorialSteps(empty, { ...defaultPrefs, galleryEnabled: false }).map(
      (s) => s.target,
    ),
    ["add", "Einstellungen"],
  );
  assert.doesNotMatch(
    tour.map((s) => s.text).join(" "),
    /ODS|Tabelle|Fotoindex/,
  );
});

test("the full tour keeps the tools and adapts to existing photos", () => {
  const filled = tutorialSteps({ count: 2, photos: 1 }, defaultPrefs);
  const noPhotos = tutorialSteps({ count: 2, photos: 0 }, defaultPrefs);
  assert.deepEqual(
    filled.map((s) => s.target),
    [
      "search",
      "add",
      "excel",
      "labels",
      "Fotos",
      "Fundstellenkarte",
      "Etiketten",
      "Einstellungen",
    ],
  );
  assert.notEqual(
    filled.find((s) => s.target === "Fotos").title,
    noPhotos.find((s) => s.target === "Fotos").title,
  );
});

test("hidden controls leave no tour targets in the collection or the sidebar", () => {
  const hidden = {
    galleryEnabled: false,
    mapEnabled: false,
    excelEnabled: false,
    labelsEnabled: false,
  };
  const targets = (visible = {}) =>
    tutorialSteps({ count: 12, photos: 3 }, { ...hidden, ...visible }).map(
      (step) => step.target,
    );
  const collection = ["search", "add"];
  assert.deepEqual(targets(), [...collection, "Einstellungen"]);
  for (const [key, steps] of Object.entries({
    galleryEnabled: ["Fotos"],
    mapEnabled: ["Fundstellenkarte"],
    excelEnabled: ["excel"],
    labelsEnabled: ["labels", "Etiketten"],
  })) {
    assert.deepEqual(targets({ [key]: true }), [
      ...collection,
      ...steps,
      "Einstellungen",
    ]);
  }
});
