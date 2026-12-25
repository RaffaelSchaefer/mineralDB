import assert from "node:assert/strict";
import test from "node:test";
import { inflateSync } from "node:zlib";
import { PDFDocument, PDFName } from "pdf-lib";
import { makePdf } from "../src/labels/pdf.ts";
import { defaultSheet } from "../src/labels/sheet.ts";

// Two pixels, translucent red and opaque blue.
const image =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAIAAAABCAYAAAD0In+KAAAAEUlEQVR4nGP4z8DgwMDw/z8ADD4DPnyO9wgAAAAASUVORK5CYII=";
const layout = {
  width: 110,
  height: 70,
  pages: 2,
  page: () => [
    { index: 0, x: 10, y: 15, width: 40, height: 30, rotated: true },
    { index: 1, x: 40, y: 15, width: 60, height: 20 },
  ],
};

async function render(design) {
  const bytes = await makePdf(
    { sheet: defaultSheet, design: { paper: "#ffffff", ...design } },
    layout,
    () => [{ kind: "logo", box: { x: 1, y: 2, w: 12, h: 12 } }],
    {},
    () => {},
  );
  const doc = await PDFDocument.load(bytes);
  return doc.getPages().map((page) => {
    const streams = page.node.Contents();
    const body = streams
      .asArray()
      .map((_, i) => inflateSync(streams.lookup(i).getContents()).toString())
      .join("");
    const resources = page.node.Resources();
    return {
      body,
      images: resources.lookup(PDFName.XObject),
      states: resources.lookup(PDFName.of("ExtGState")),
    };
  });
}

// Positions in the local, bottom-up coordinates of each label, in mm.
function millimetres(body, pattern) {
  return Array.from(body.matchAll(pattern), (match) =>
    match
      .slice(1)
      .map((value) => Number(((Number(value) * 25.4) / 72).toFixed(6))),
  );
}

test("cover crops both axes to the rotated and upright labels and restores graphics state before the logo", async () => {
  const [first, second] = await render({
    background: { image, opacity: 0.25, fit: "cover" },
    logo: image,
    logoOpacity: 0.65,
  });
  const { body, images, states } = first;
  assert.deepEqual(millimetres(body, /^0 -1 1 0 (\S+) (\S+) cm/gm), [[40, 55]]);
  assert.deepEqual(millimetres(body, /^(\S+) (\S+) (\S+) (\S+) re\nW\nn/gm), [
    [0, -30, 40, 30],
    [40, 35, 60, 20],
  ]);
  assert.deepEqual(
    millimetres(body, /BackgroundOpacity gs\n1 0 0 1 (\S+) (\S+) cm/g),
    [
      [-10, -30],
      [40, 30],
    ],
  );
  assert.equal(
    body.match(/\/Background Do\nQ\nQ\nq\n\/LogoOpacity gs/g).length,
    2,
  );
  assert.match(body, /\/Logo Do\nQ\nQ\n1 1 1 rg/);

  const ref = images.get(PDFName.of("Background"));
  assert.ok(ref);
  assert.equal(ref, images.get(PDFName.of("Logo")));
  assert.equal(ref, second.images.get(PDFName.of("Background")));
  const mask = images
    .lookup(PDFName.of("Background"))
    .dict.lookup(PDFName.of("SMask"));
  assert.deepEqual([...inflateSync(mask.getContents())], [64, 255]);
  for (const [layer, opacity] of [
    ["Background", 0.25],
    ["Logo", 0.65],
  ]) {
    const key = PDFName.of(layer + "Opacity");
    assert.equal(
      states.lookup(key).lookup(PDFName.of("ca")).asNumber(),
      opacity,
    );
    assert.equal(states.get(key), second.states.get(key));
  }
});

test("contain centers the whole image without stretching or clipping", async () => {
  const [{ body }] = await render({
    background: { image, opacity: 1, fit: "contain" },
  });
  assert.doesNotMatch(body, /\nW\n| gs\n/);
  assert.deepEqual(millimetres(body, /q\n1 0 0 1 (\S+) (\S+) cm/g), [
    [0, -25],
    [50, 35],
  ]);
  assert.deepEqual(
    millimetres(
      body,
      /^(\S+) 0 0 (\S+) 0 0 cm\n1 0 0 1 0 0 cm\n\/Background Do/gm,
    ),
    [
      [40, 20],
      [40, 20],
    ],
  );
});

test("zero-opacity artwork is never decoded or embedded", async () => {
  const pages = await render({
    background: { image: "unused", opacity: 0, fit: "cover" },
    logo: "unused",
    logoOpacity: 0,
  });
  for (const { body, images } of pages) {
    assert.equal(images.keys().length, 0);
    assert.doesNotMatch(body, / Do\n| gs\n|\nW\n/);
    assert.equal(body.match(/ re\nf\n/g).length, 2);
  }
});
