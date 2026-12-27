import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test, { afterEach } from "node:test";
import { PDFDocument } from "pdf-lib";
import { setLanguage } from "../src/i18n.ts";
import {
  customTitle,
  missingFields,
  usedFields,
} from "../src/labels/customText.ts";
import {
  arrange,
  customItem,
  drawLabel,
  fieldText,
  textItem,
} from "../src/labels/design.ts";
import { preview } from "../src/labels/mcp.ts";
import { prepare, renderPdf, sendPdf } from "../src/labels/output.ts";
import { planSheet } from "../src/labels/packing.ts";
import { localSample } from "../src/labels/sample.ts";
import { labelQuery, localSpecimen, specimen } from "../src/labels/specimen.ts";
import {
  builtin,
  importDesign,
  legacyLibrary,
  readLibrary,
} from "../src/labels/templates.ts";

afterEach(() => setLanguage("de"));

const fields = new Map(
  [
    ["Länge", "number", "mm"],
    ["Breite", "number", "mm"],
    ["Höhe", "number", "mm"],
    ["Gewicht", "number", "g"],
    ["Erwerbsdatum", "date", ""],
    ["Beschreibung", "multiline", ""],
    ["Schrank", "text", ""],
  ].map(([name, kind, unit], i) => [
    i + 1,
    { id: i + 1, name, kind, unit, visible: false },
  ]),
);
const row = {
  id: 8,
  code: "M8",
  mineral: "Fluorit",
  place: "",
  country: "",
  form: "",
  year: "",
  companions: "",
  provenance: "",
  customValues: {
    1: "38",
    2: "24",
    3: "16",
    4: "12.5",
    5: "2024-02-29",
    6: "Würfel\n auf {Nummer}",
    7: "Privat Z9",
  },
};
const measure = (_, text) => text.length * 0.5;
function item(...ids) {
  const box = customItem(fields.get(ids[0]));
  box.custom.ids = ids;
  return box;
}
function saved(...items) {
  const draft = { ...builtin("Leere Fläche"), name: "Dosen" };
  draft.design.items.push(...items);
  return draft;
}

test("single fields use local formatting, live names and units, including hidden columns and literal text", () => {
  const weight = item(4);
  const date = item(5);
  const description = item(6);
  const { design } = saved(weight, date, description);
  const text = (box, definitions = fields) =>
    fieldText(
      box,
      design,
      localSpecimen(row, usedFields([design], definitions)),
    );
  assert.equal(text(weight), "12,5 g");
  weight.custom.showName = true;
  assert.equal(text(weight), "Gewicht: 12,5 g");
  assert.equal(text(date), "29.02.2024");
  assert.equal(text(description), "Würfel auf {Nummer}");
  assert.equal(
    fieldText(
      weight,
      design,
      localSpecimen({ ...row, customValues: { 4: "0" } }, fields),
    ),
    "Gewicht: 0 g",
  );
  for (const empty of [undefined, {}, { 4: "  " }]) {
    assert.equal(
      fieldText(
        weight,
        design,
        localSpecimen({ ...row, customValues: empty }, fields),
      ),
      "",
    );
  }
  setLanguage("en");
  assert.equal(text(date), "02/29/2024");
  const renamed = new Map(fields);
  renamed.set(4, { ...fields.get(4), name: "Mass", unit: "ct" });
  assert.equal(customTitle(weight.custom, renamed), "Mass");
  assert.equal(text(weight, renamed), "Mass: 12.5 ct");
  weight.custom.showUnit = false;
  assert.equal(text(weight, renamed), "Mass: 12.5");
  renamed.delete(4);
  renamed.set(8, { ...fields.get(4), id: 8 });
  assert.equal(customTitle(weight.custom, renamed), "Missing field");
  assert.equal(text(weight, renamed), "");
  assert.equal(missingFields(design, renamed), design.items.indexOf(weight));
  assert.equal(fieldText(date, design, localSample(fields)), "05/12/2018");
});

test("dimensions omit gaps, retain zero and only merge identical units", () => {
  const sizes = item(1, 2, 3);
  const { design } = saved(sizes);
  const text = (customValues) =>
    fieldText(sizes, design, localSpecimen({ ...row, customValues }, fields));
  assert.equal(customTitle(sizes.custom, fields), "Länge × Breite × Höhe");
  assert.equal(text(row.customValues), "38 × 24 × 16 mm");
  assert.equal(text({ 1: "0", 3: "16" }), "0 × 16 mm");
  assert.equal(text({ 2: "0.000000000000001" }), "0,000000000000001 mm");
  assert.equal(text({}), "");
  sizes.custom.showName = true;
  assert.equal(text({ 1: "38", 2: "24" }), "Länge: 38 mm × Breite: 24 mm");
  sizes.custom.showName = false;
  sizes.custom.ids = [4, 1];
  sizes.custom.separator = " · ";
  assert.equal(text(row.customValues), "12,5 g · 38 mm");
  sizes.custom.showUnit = false;
  assert.equal(text(row.customValues), "12,5 · 38");
});

test("library and backup references survive, external and legacy files cannot bind local IDs", () => {
  const sizes = item(1, 2, 3);
  sizes.box = { x: 2, y: 4, w: 60, h: 12 };
  sizes.bold = true;
  const hidden = { ...item(7), visible: false };
  const template = saved(sizes, hidden);
  const raw = JSON.stringify({
    version: 1,
    templates: [template],
    favorite: "saved:Dosen",
  });
  assert.doesNotMatch(raw, /customValues|Privat Z9|Schrank|12\.5/);
  const restored = readLibrary(JSON.parse(raw));
  assert.deepEqual(restored.templates, [template]);
  assert.deepEqual(
    [...usedFields([template.design], fields).keys()],
    [1, 2, 3],
  );
  const foreign = importDesign({ version: 1, template }, []);
  const legacy = legacyLibrary([JSON.stringify([template]), null, null]);
  for (const { design } of [foreign, legacy.templates[0]]) {
    assert.equal(usedFields([design], fields).size, 0);
    const copy = design.items.at(-2);
    assert.deepEqual(copy.custom.ids, [null, null, null]);
    assert.deepEqual(design.items.at(-1).custom.ids, [null]);
    assert.deepEqual(copy.box, sizes.box);
    assert.ok(copy.bold);
    assert.equal(fieldText(copy, design, localSpecimen(row, fields)), "");
    copy.custom.ids[0] = 4;
    assert.equal(fieldText(copy, design, localSpecimen(row, fields)), "12,5 g");
  }
  assert.deepEqual(sizes.custom.ids, [1, 2, 3]);
  for (const custom of [
    null,
    {},
    ...[
      { ids: [] },
      { ids: [-1] },
      { ids: ["1"] },
      { ids: [1.5] },
      { ids: [2 ** 53] },
      { separator: "{}" },
      { showUnit: 1 },
      { showName: "yes" },
      { value: "Privat" },
    ].map((patch) => ({ ...sizes.custom, ...patch })),
  ]) {
    const bad = saved({ ...sizes, custom });
    assert.throws(() => importDesign({ version: 1, template: bad }, []));
    assert.deepEqual(
      readLibrary({ ...restored, templates: [bad] }).unreadable,
      [bad],
    );
  }
});

test("standard label queries, text placeholders and the assistant renderer cannot opt into custom fields", () => {
  const base = { action: "labelRows", params: { ids: [8] } };
  assert.deepEqual(labelQuery([8]), base);
  assert.deepEqual(
    labelQuery(
      [8],
      usedFields([saved({ ...item(7), visible: false }).design], fields),
    ),
    base,
  );
  const data = localSpecimen(row, usedFields([saved(item(4)).design], fields));
  assert.deepEqual([...data.custom.keys()], [4]);
  assert.equal(specimen(row).custom, undefined);
  assert.equal(localSpecimen(row).custom, undefined);
  const text = "{Schrank} {custom:7} {Number}";
  assert.equal(
    fieldText(
      { ...textItem(), text },
      saved().design,
      localSpecimen(row, fields),
    ),
    "{Schrank} {custom:7} M8",
  );
  const layout = {
    design: {
      name: "Test",
      preset: "Leere Fläche",
      box_size_mm: { width: 60, height: 30 },
    },
    items: [{ field: "text", text, custom: item(7).custom }],
  };
  const drawing = JSON.parse(preview(JSON.stringify({ layout, row }), measure));
  assert.deepEqual(
    drawing.marks.map((m) => m.text),
    ["{Schrank} {custom:7} M8"],
  );
});

test("local preflight, copies, PDF and print use the preview marks and only visible field IDs", async (t) => {
  const requests = [];
  const outputs = [];
  const rows = [row, { ...row, id: 9, customValues: { 1: "0", 3: "18" } }];
  globalThis.window = {
    __TAURI_INTERNALS__: {
      invoke: async (cmd, data, options) => {
        if (cmd === "label_pdf") {
          outputs.push([options.headers["x-label-action"], data]);
          return "cancelled";
        }
        assert.equal(cmd, "request");
        requests.push(data.req);
        return rows;
      },
    },
  };
  t.after(() => {
    delete globalThis.window;
  });
  const template = saved(item(1, 2, 3), item(4), {
    ...item(7),
    visible: false,
  });
  const { design, sheet } = template;
  sheet.copies = 2;
  const layout = planSheet(sheet, 2, "cut");
  const metrics = {
    measure,
    missing: () => [],
    bytes: {
      Sans: readFileSync(
        new URL(import.meta.resolve("dejavu-fonts-ttf/ttf/DejaVuSans.ttf")),
      ),
    },
  };
  const signal = new AbortController().signal;
  const run = (allowed) =>
    prepare([8, 9], template, layout, metrics, signal, () => {}, allowed);
  const job = await run(fields);
  assert.deepEqual(requests[0], {
    action: "labelRowsWithFields",
    ids: [8, 9],
    fieldIds: [1, 2, 3, 4],
  });
  assert.deepEqual(job.issues, []);
  for (const slot of layout.page(0)) {
    const entry = localSpecimen(rows[slot.index], fields);
    const view = drawLabel(template, arrange(design, sheet), entry, measure);
    assert.deepEqual(job.draw(slot.index, slot), view.marks);
    assert.deepEqual(
      view.marks.map((m) => m.text),
      slot.index ? ["0 × 18 mm"] : ["38 × 24 × 16 mm", "12,5 g"],
    );
  }
  const bytes = await renderPdf(
    job,
    template,
    layout,
    metrics,
    signal,
    () => {},
  );
  assert.equal((await PDFDocument.load(bytes)).getPageCount(), 1);
  for (const action of ["save", "open"]) await sendPdf(action, bytes);
  assert.deepEqual(outputs, [
    ["save", bytes],
    ["open", bytes],
  ]);
  const restricted = await run();
  assert.deepEqual(requests[1], { action: "labelRows", ids: [8, 9] });
  assert.deepEqual(
    restricted.issues.map((i) => i.blocked),
    [true, true],
  );
  await assert.rejects(
    renderPdf(restricted, template, layout, metrics, signal, () => {}),
    /leere Etiketten/,
  );
});
