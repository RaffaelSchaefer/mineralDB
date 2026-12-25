import assert from "node:assert/strict";
import test from "node:test";
import { defaultPrefs } from "../src/preferences.ts";
import { tutorialSteps } from "../src/tutorialSteps.ts";

test("the first step matches the collection and every feature is shown by default", () => {
  const empty = tutorialSteps({ count: 0, photos: 0 }, defaultPrefs);
  assert.deepEqual(
    empty.map((step) => step.target),
    [
      "add",
      "search",
      "excel",
      "labels",
      "Fotos",
      "Fundstellenkarte",
      "Etiketten",
      "Einstellungen",
    ],
  );
  const filled = tutorialSteps({ count: 2, photos: 1 }, defaultPrefs);
  assert.equal(filled[0].target, "search");
  assert.deepEqual(
    filled.slice(2).map((step) => step.target),
    empty.slice(2).map((step) => step.target),
  );
  assert.notEqual(
    filled.find((step) => step.target === "Fotos").title,
    empty.find((step) => step.target === "Fotos").title,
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
