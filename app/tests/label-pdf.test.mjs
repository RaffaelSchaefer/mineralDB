import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { inflateSync } from "node:zlib";
import { PDFDocument, PDFName, PrintScaling } from "pdf-lib";
import { makePdf } from "../src/labels/pdf.ts";
import { defaultSheet, layoutSheet } from "../src/labels/sheet.ts";

const pt = 72 / 25.4;
const design = { paper: "#ff0000" };
const sheet = { ...defaultSheet, start: 24, copies: 2 };
const layout = layoutSheet(sheet, 1);
const template = { design, sheet };

// Inspect the saved PDF, including the actual drawing commands in points.
function content(page) {
  const streams = page.node.Contents();
  return streams
    .asArray()
    .map((_, i) => inflateSync(streams.lookup(i).getContents()).toString())
    .join("");
}

function assertMm(values, expected) {
  const mm = values.map((value) => Number(value) / pt);
  assert.equal(mm.length, expected.length);
  expected.forEach((value, i) =>
    assert.ok(
      Math.abs(mm[i] - value) < 1e-6,
      `Expected ${value} mm, got ${mm[i]} mm`,
    ),
  );
}

test("print at actual size, keep used slots blank and carry copies to the next page", async () => {
  const progress = [];
  const indices = [];
  const draw = (index) => {
    indices.push(index);
    return [
      {
        kind: "path",
        x: 1,
        y: 2,
        scale: 0.5,
        d: "M0 0H2",
        stroke: 0.4,
        color: "#00ff00",
      },
      {
        kind: "path",
        x: 2,
        y: 3,
        scale: 1,
        d: "M0 0H2V2H0Z",
        color: "#0000ff",
      },
    ];
  };
  const bytes = await makePdf(template, layout, draw, {}, (page) =>
    progress.push(page),
  );
  assert.deepEqual(progress, [1, 2]);
  assert.deepEqual(indices, [0, 0]);
  const doc = await PDFDocument.load(bytes);
  assert.equal(doc.getPageCount(), 2);
  assert.equal(
    doc.catalog.getOrCreateViewerPreferences().getPrintScaling(),
    PrintScaling.None,
  );
  for (const [i, page] of doc.getPages().entries()) {
    assertMm([page.getWidth(), page.getHeight()], [210, 297]);
    const body = content(page);
    const [x, y] = i === 0 ? [140, 12] : [10, 257];
    assert.equal(body.match(/ re\n/g)?.length, 1);
    assertMm(body.match(/1 0 0 rg\n(.+) re\nf/)[1].split(" "), [x, y, 60, 30]);
    const translate = body.match(/1 0 0 1 (\S+) (\S+) cm/);
    assertMm(translate.slice(1), [x + 1, y + 28]);
    assertMm(body.match(/(\S+) 0 0 (-\S+) 0 0 cm/).slice(1), [0.5, -0.5]);
    assert.match(body, /0 1 0 RG\n0.4 w[\s\S]*\nS\n/);
    assert.match(body, /0 0 1 rg[\s\S]*\nh\nf\n/);
  }
});

test("embed a font once for all labels and preserve the baseline and type size", async () => {
  const Sans = readFileSync(
    new URL(import.meta.resolve("dejavu-fonts-ttf/ttf/DejaVuSans.ttf")),
  );
  const draw = () => [
    {
      kind: "text",
      text: "Größe CaCO₃",
      face: "Sans",
      size: 3,
      x: 5,
      y: 10,
      color: "#000000",
    },
  ];
  const bytes = await makePdf(
    { sheet, design: { ...design, logo: "unused" } },
    layout,
    draw,
    { Sans },
    () => {},
  );
  const doc = await PDFDocument.load(bytes);
  const refs = doc.getPages().map((page) => {
    const resources = page.node.Resources();
    assert.equal(resources.lookup(PDFName.XObject).keys().length, 0);
    return resources.lookup(PDFName.Font).get(PDFName.of("Sans"));
  });
  assert.ok(refs[0]);
  assert.equal(refs[0], refs[1]);
  const body = content(doc.getPage(1));
  assertMm(body.match(/\/Sans (\S+) Tf/).slice(1), [3]);
  assertMm(body.match(/1 0 0 1 (\S+) (\S+) Tm/).slice(1), [15, 277]);
  const glyphs = body.match(/<([0-9A-F]+)> Tj/)[1].match(/.{4}/g);
  assert.equal(glyphs.length, draw()[0].text.length);
  assert.ok(!glyphs.includes("0000"), "Missing glyph in the font subset");
});

test("embed all of Tinos to preserve the glyphs in box labels", async () => {
  const Tinos = readFileSync(
    new URL(
      import.meta
        .resolve("@expo-google-fonts/tinos/400Regular/Tinos_400Regular.ttf"),
    ),
  );
  const draw = () => [
    {
      kind: "text",
      text: "Größe",
      face: "Tinos",
      size: 2,
      x: 2,
      y: 4,
      color: "#000000",
    },
  ];
  const bytes = await makePdf(template, layout, draw, { Tinos }, () => {});
  const doc = await PDFDocument.load(bytes);
  const fonts = doc.getPage(0).node.Resources().lookup(PDFName.Font);
  const type0 = fonts.lookup(PDFName.of("Tinos"));
  const cid = type0.lookup(PDFName.of("DescendantFonts")).lookup(0);
  const descriptor = cid.lookup(PDFName.of("FontDescriptor"));
  const font = descriptor.lookup(PDFName.of("FontFile2"));
  assert.deepEqual(inflateSync(font.getContents()), Tinos);
});

test("center a 2:1 logo in its square box without stretching or embedding it twice", async () => {
  const logo =
    "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAIAAAABCAIAAAB7QOjdAAAAD0lEQVR4nGOQ0LvqVeACAAbTAhoH5nNfAAAAAElFTkSuQmCC";
  const draw = () => [{ kind: "logo", box: { x: 4, y: 3, w: 10, h: 10 } }];
  const bytes = await makePdf(
    { sheet, design: { ...design, logo } },
    layout,
    draw,
    {},
    () => {},
  );
  const doc = await PDFDocument.load(bytes);
  const refs = doc
    .getPages()
    .map((page) =>
      page.node.Resources().lookup(PDFName.XObject).get(PDFName.of("Logo")),
    );
  assert.ok(refs[0]);
  assert.equal(refs[0], refs[1]);
  const body = content(doc.getPage(1));
  assertMm(body.match(/1 0 0 1 (\S+) (\S+) cm/).slice(1), [14, 276.5]);
  assertMm(
    body.match(/(\S+) 0 0 (\S+) 0 0 cm\n1 0 0 1 0 0 cm\n\/Logo Do/).slice(1),
    [10, 5],
  );
});

test("do not produce a blank PDF for an empty selection", async () => {
  await assert.rejects(
    makePdf(
      template,
      layoutSheet(sheet, 0),
      () => [],
      {},
      () => {},
    ),
    /keine Etiketten/,
  );
});
