import assert from "node:assert/strict";
import test from "node:test";
import { inflateSync } from "node:zlib";
import { PDFDocument, PDFName } from "pdf-lib";
import { setLanguage } from "../src/i18n.ts";
import {
  arrange,
  drawLabel,
  expandText,
  fieldText,
  presets,
  textItem,
  usesPhoto,
} from "../src/labels/design.ts";
import { preview, save } from "../src/labels/mcp.ts";
import { prepare } from "../src/labels/output.ts";
import { planSheet } from "../src/labels/packing.ts";
import { makePdf } from "../src/labels/pdf.ts";
import { inspectLabel } from "../src/labels/preflight.ts";
import { sample } from "../src/labels/sample.ts";
import { defaultSheet } from "../src/labels/sheet.ts";
import { localSpecimen, specimen } from "../src/labels/specimen.ts";
import { builtin, importDesign, readLibrary } from "../src/labels/templates.ts";

// Synthetic JPEGs, landscape red (2 × 1) and portrait blue (1 × 2).
const red =
  "data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/2wBDAQkJCQwLDBgNDRgyIRwhMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjL/wAARCAABAAIDASIAAhEBAxEB/8QAFQABAQAAAAAAAAAAAAAAAAAAAAb/xAAUEAEAAAAAAAAAAAAAAAAAAAAA/8QAFQEBAQAAAAAAAAAAAAAAAAAABgf/xAAUEQEAAAAAAAAAAAAAAAAAAAAA/9oADAMBAAIRAxEAPwCLAGVxf//Z";
const blue =
  "data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/2wBDAQkJCQwLDBgNDRgyIRwhMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjL/wAARCAACAAEDASIAAhEBAxEB/8QAFQABAQAAAAAAAAAAAAAAAAAAAAf/xAAUEAEAAAAAAAAAAAAAAAAAAAAA/8QAFQEBAQAAAAAAAAAAAAAAAAAABQf/xAAUEQEAAAAAAAAAAAAAAAAAAAAA/9oADAMBAAIRAxEAPwCOALiMf//Z";

function mm(points) {
  return points.map((n) => Number(((Number(n) * 25.4) / 72).toFixed(6)));
}

const metrics = { measure: (_, value) => value.length / 2, missing: () => [] };
const photo = (draft) =>
  draft.design.items.find((item) => item.field === "photo");
const draw = (draft, row) =>
  drawLabel(draft, arrange(draft.design, draft.sheet), row, metrics.measure);

test("upgrading old designs, including a full one, preserves every existing field and drawing", () => {
  for (const preset of presets) {
    const old = { ...builtin(preset), name: "Archiv" };
    old.design.items = old.design.items.filter(
      (item) => item.field !== "photo",
    );
    if (preset === "Leere Fläche")
      while (old.design.items.length < 500) old.design.items.push(textItem());
    const library = readLibrary({
      version: 1,
      templates: [old],
      favorite: "saved:Archiv",
    });
    const [upgraded] = library.templates;
    assert.deepEqual(library.unreadable, []);
    assert.equal(photo(upgraded).visible, false);
    assert.deepEqual(upgraded.design.items.slice(0, -1), old.design.items);
    assert.deepEqual(
      draw(upgraded, { ...sample(), photo: red }),
      draw(old, sample()),
    );
  }
});

test("only settings round-trip, and neither placeholders nor proposals can access photos", () => {
  const template = { ...builtin("Leere Fläche"), name: "Fotos" };
  const box = { x: 5, y: 10, w: 40, h: 60 };
  Object.assign(photo(template), { visible: true, box, fit: "cover" });
  const row = { ...sample(), id: 8, photo: red, path: "/private/file.jpg" };
  assert.equal(specimen(row).photo, undefined);
  assert.equal(localSpecimen(row).photo, undefined);
  const local = localSpecimen(row, new Map(), undefined, red);
  assert.equal(fieldText(photo(template), template.design, local), "");
  assert.equal(
    expandText("{photo} {Stufenfoto}", local),
    "{photo} {Stufenfoto}",
  );
  assert.deepEqual(draw(template, local).marks, [
    {
      kind: "photo",
      source: red,
      fit: "cover",
      box: { x: 2, y: 3, w: 16, h: 18 },
    },
  ]);
  const json = JSON.stringify({ version: 1, template });
  assert.doesNotMatch(json, /base64|file\.jpg|M-2043/);
  assert.deepEqual(importDesign(JSON.parse(json), []), template);
  for (const patch of [
    { fit: "stretch" },
    { text: row.path },
    { source: blue },
    { path: row.path },
    { box: { ...box, source: red } },
  ]) {
    const file = JSON.parse(json);
    Object.assign(photo(file.template), patch);
    assert.throws(() => importDesign(file, []));
  }
  const layout = {
    design: {
      name: "Test",
      preset: "Inventar",
      box_size_mm: { width: 40, height: 30 },
    },
    items: [{ field: "mineral" }],
  };
  assert.doesNotMatch(
    preview(JSON.stringify({ layout, row }), metrics.measure),
    /base64|file\.jpg/,
  );
  layout.items.push({ field: "photo" });
  assert.throws(() =>
    preview(JSON.stringify({ layout, row }), metrics.measure),
  );
  assert.throws(() => save(JSON.stringify({ layout, names: [], lang: "de" })));
});

test("preflight loads only visible local photos, freezes each result for copies, and names failed files without leaking paths", async (t) => {
  const source = [red, blue, null, null];
  const rows = source.map((_, i) => ({
    ...sample(),
    id: i + 1,
    code: "M-" + i,
  }));
  const ids = rows.map((row) => row.id);
  const calls = [];
  globalThis.window = {
    __TAURI_INTERNALS__: {
      invoke: async (cmd, input) => {
        if (cmd === "request") return rows;
        calls.push([cmd, input.id]);
        if (input.id === 4) throw Error("/private/file.jpg");
        return source[input.id - 1];
      },
    },
  };
  t.after(() => {
    delete globalThis.window;
    setLanguage("de");
  });
  const draft = builtin("Sammlungsdose");
  draft.sheet.copies = 2;
  const layout = planSheet(draft.sheet, ids.length, "cut");
  const run = (fields) =>
    prepare(
      ids,
      draft,
      layout,
      metrics,
      new AbortController().signal,
      () => {},
      fields,
    );
  await run(new Map());
  photo(draft).visible = true;
  assert.ok(usesPhoto(draft.design));
  await run(undefined); // A print proposal has no local field catalog.
  assert.deepEqual(calls, []);
  const checked = await run(new Map());
  assert.deepEqual(
    calls,
    ids.map((id) => ["label_photo", id]),
  );
  assert.equal(checked.issues.length, 1);
  const [issue] = checked.issues;
  assert.equal(issue.name, "M-3 · Fluorit");
  assert.equal(issue.blocked, false);
  assert.match(issue.reasons[0], /Stufenfoto/);
  assert.doesNotMatch(JSON.stringify(checked.issues), /private|jpg|base64/);
  for (const slot of layout.page(0)) {
    const i = slot.index;
    const expected = draw(draft, { ...rows[i], photo: source[i] ?? undefined });
    assert.deepEqual(checked.draw(i, slot), expected.marks);
  }
  assert.equal(calls.length, 4);
  setLanguage("en");
  const only = builtin("Leere Fläche");
  photo(only).visible = true;
  assert.equal(draw(only, { photo: blue }).marks[0].fit, "contain");
  assert.equal(draw(only, {}).empty, true);
  const unavailable = inspectLabel(
    draw(only, { photo: null }),
    rows[3],
    metrics,
    3,
    0,
  );
  assert.ok(unavailable.blocked);
  assert.match(unavailable.reasons.join(" "), /specimen photo/);
});

test("each label draws its own JPEG, centered or clipped, and copies reuse it across sheets", async () => {
  const box = { x: 4, y: 3, w: 10, h: 10 };
  const labels = [
    [{ kind: "photo", box, source: red, fit: "contain" }],
    [{ kind: "photo", box, source: blue, fit: "cover" }],
    [],
  ];
  const slots = [
    { index: 0, x: 10, y: 15 },
    { index: 1, x: 70, y: 15, rotated: true },
    { index: 2, x: 100, y: 15 },
  ];
  const bytes = await makePdf(
    { sheet: defaultSheet, design: { paper: "#ffffff" } },
    {
      width: 200,
      height: 100,
      pages: 2,
      page: (i) => (i ? [slots[0]] : slots),
    },
    (index) => labels[index],
    {},
    () => {},
  );
  const [first, second] = (await PDFDocument.load(bytes)).getPages();
  const streams = first.node.Contents();
  const body = streams
    .asArray()
    .map((_, i) => inflateSync(streams.lookup(i).getContents()).toString())
    .join("");
  const names = Array.from(body.matchAll(/\/(\S+) Do/g), ([, name]) =>
    PDFName.of(name),
  );
  const images = first.node.Resources().lookup(PDFName.XObject);
  assert.equal(names.length, 2);
  assert.equal(images.keys().length, 2);
  assert.deepEqual(
    names.map(
      (name) =>
        "data:image/jpeg;base64," +
        Buffer.from(images.lookup(name).getContents()).toString("base64"),
    ),
    [red, blue],
  );
  const copies = second.node.Resources().lookup(PDFName.XObject);
  assert.deepEqual(copies.values(), [images.get(names[0])]);

  // PDF coordinates are bottom-up, local to the label after rotation.
  assert.deepEqual(
    Array.from(
      body.matchAll(
        /^1 0 0 1 (\S+) (\S+) cm\n1 0 0 1 0 0 cm\n(\S+) 0 0 (\S+) 0 0 cm/gm,
      ),
      (m) => mm(m.slice(1)),
    ),
    [
      [14, 74.5, 10, 5],
      [4, -18, 10, 20],
    ],
  );
  assert.deepEqual(
    Array.from(body.matchAll(/^(.+) re\nW\nn/gm), (m) => mm(m[1].split(" "))),
    [[4, -13, 10, 10]],
  );
  assert.match(body, / Do\nQ\nQ\nQ\n1 1 1 rg/);
});
