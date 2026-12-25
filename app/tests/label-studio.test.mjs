import assert from "node:assert/strict";
import test from "node:test";
import { setLanguage } from "../src/i18n.ts";
import { fields, textItem } from "../src/labels/design.ts";
import { orderSheet, restoreSizes } from "../src/labels/order.ts";
import {
  builtin,
  designKey,
  designName,
  nameError,
  unusedName,
  legacyLibrary,
  readLibrary,
  importDesign,
} from "../src/labels/templates.ts";
import { planSheet } from "../src/labels/packing.ts";

test("language changes translate presets and new content without changing stored designs or keys", (t) => {
  t.after(() => setLanguage("de"));
  const preset = builtin("Sammlungsdose");
  const saved = { ...preset, name: "Inventory" };
  saved.design.items.push(textItem());
  const original = JSON.stringify(saved);
  assert.equal(fields.place(), "Fundort");
  assert.equal(designName(preset), "Sammlungsdose");
  const invalid = planSheet({ ...orderSheet, width: 0 }, 1, "cut");
  assert.match(invalid.error, /Etikettenmaße/);

  setLanguage("en");
  assert.equal(fields.place(), "Locality");
  assert.equal(designName(preset), "Specimen box");
  assert.equal(designKey(preset), "Sammlungsdose");
  assert.equal(designName(saved), "Inventory");
  assert.equal(designKey(saved), "saved:Inventory");
  assert.equal(nameError("Inventory", [saved], "Inventory"), "");
  assert.match(nameError("inventory", []), /already in use/);
  assert.match(invalid.error, /Label dimensions/);
  assert.equal(textItem().text, "Custom text");
  const fresh = builtin("Sammlungsdose");
  const caption = (d) => d.design.items.find((i) => i.field === "caption").text;
  assert.equal(caption(fresh), "Mineral collection");
  assert.equal(caption(saved), "Mineraliensammlung");
  assert.equal(JSON.stringify(saved), original);

  setLanguage("de");
  assert.equal(designName(fresh), "Sammlungsdose");
  assert.equal(caption(fresh), "Mineral collection");
  assert.equal(textItem().text, "Eigener Text");
  assert.match(invalid.error, /Etikettenmaße/);
});

test("the default sheet leaves a 3 mm gutter on both axes with no extra outer gap", () => {
  const plan = planSheet(orderSheet, 42, "cut");
  assert.equal(plan.error, null);
  assert.equal(plan.capacity, 32);
  const slots = plan.page(0);
  assert.equal(slots[0].x, 10);
  assert.equal(slots[0].y, 10);
  assert.equal(slots[1].x - slots[0].x - slots[0].width, 3);
  assert.equal(slots[plan.columns].y - slots[0].y - slots[0].height, 3);
});

test("adding, removing and sorting specimens keeps sizes with their original ID", () => {
  const a = { width: 25, height: 25 },
    b = { width: 55, height: 37 };
  const order = {
    byId: new Map([
      [20, a],
      [50, b],
      [40, b],
    ]),
  };
  const sizes = restoreSizes([50, 10, 20, 30], order);
  assert.deepEqual(
    [...sizes],
    [
      [0, b],
      [2, a],
    ],
  );
  assert.equal(restoreSizes([20]).size, 0);
  assert.equal(order.byId.size, 3);
});

test("design names are unique even when users change case, trim, or copy a design", () => {
  const list = [{ name: "Haus" }, { name: "Haus – Kopie" }];
  assert.ok(nameError("   ", list));
  assert.ok(nameError(" haus ", list));
  assert.ok(nameError("inventar", list));
  assert.ok(nameError("Inventory", list));
  assert.equal(nameError("Haus", list, "Haus"), "");
  assert.equal(unusedName("Haus – Kopie", list), "Haus – Kopie 2");
  const long = "s".repeat(70);
  assert.equal(unusedName(long, [{ name: long }]).length, 70);
});

test("migrate the old library, draft and default together, retaining unreadable data", () => {
  const own = { ...builtin("Inventar"), name: "Archiv" };
  const unsaved = builtin("Sammlungsdose");
  unsaved.design.items.find((i) => i.field === "provenance").text = "Freitext";
  const library = legacyLibrary([
    JSON.stringify([own, { name: "defekt" }, null]),
    JSON.stringify(unsaved),
    designKey(own),
  ]);
  assert.deepEqual(
    library.templates.map((d) => d.name),
    ["Letzter Entwurf", "Archiv"],
  );
  assert.deepEqual(library.unreadable, [{ name: "defekt" }, null]);
  assert.equal(library.favorite, "saved:Archiv");
  assert.deepEqual(readLibrary(JSON.parse(JSON.stringify(library))), library);
  assert.deepEqual(legacyLibrary(["{", "}", null]).unreadable, ["{", "}"]);
  assert.equal(legacyLibrary([null, null, null]), undefined);
  assert.deepEqual(
    legacyLibrary([JSON.stringify([own]), JSON.stringify(own), null]).templates,
    [own],
  );
  assert.throws(
    () => readLibrary({ version: 2, templates: [] }),
    /nicht lesbar/,
  );
});

test("old designs gain only hidden fields and imported designs never overwrite an existing one", () => {
  const draft = { ...builtin("Systematik"), name: "Test" };
  draft.design.items = draft.design.items.filter(
    (i) => !["strunz", "system", "lapis"].includes(i.field),
  );
  const file = { version: 1, template: draft };
  const imported = importDesign(file, [draft]);
  assert.equal(imported.name, "Test 2");
  assert.deepEqual(
    imported.design.items.slice(-3).map((i) => [i.field, i.visible]),
    [
      ["system", false],
      ["strunz", false],
      ["lapis", false],
    ],
  );
  assert.equal(draft.name, "Test");
  for (const change of [
    { logo: "https://example.invalid/logo.png" },
    { logo: "data:image/png;base64,abc" },
    { paper: "url(http://example.invalid)" },
    { items: [null] },
    { items: [{ ...draft.design.items[0], field: "source" }] },
    { items: [{ ...draft.design.items[0], box: { x: -1, y: 0, w: 1, h: 1 } }] },
  ]) {
    assert.throws(() =>
      importDesign(
        {
          version: 1,
          template: { ...draft, design: { ...draft.design, ...change } },
        },
        [],
      ),
    );
  }
  for (const invalid of [
    {},
    null,
    [],
    { version: 2, template: draft },
    { version: 1, template: { name: "" } },
  ])
    assert.throws(() => importDesign(invalid, []));
});
