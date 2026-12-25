import assert from "node:assert/strict";
import test from "node:test";
import { defaultSheet, layoutSheet, paperSize } from "../src/labels/sheet.ts";

test("landscape rotates the paper, leaving the label dimensions alone", () => {
  for (const [format, width, height] of [
    ["A3", 297, 420],
    ["A4", 210, 297],
    ["A5", 148, 210],
    ["A6", 105, 148],
    ["custom", 120, 200],
  ]) {
    const sheet = {
      ...defaultSheet,
      format,
      customWidth: 120,
      customHeight: 200,
    };
    assert.deepEqual(paperSize(sheet), { width, height });
    const layout = layoutSheet({ ...sheet, landscape: true }, 2);
    assert.equal(layout.error, null);
    assert.equal(layout.width, height);
    assert.equal(layout.height, width);
    assert.deepEqual(layout.page(0)[1], { x: 75, y: 10, index: 1 });
  }
});

test("exact fit with decimal dimensions and asymmetric margins leaves no trailing gap", () => {
  const sheet = {
    ...defaultSheet,
    format: "custom",
    customWidth: 100,
    customHeight: 70,
    left: 3.9,
    right: 2.4,
    top: 4,
    bottom: 3,
    width: 31.1,
    gapX: 0.2,
    gapY: 3,
  };
  const layout = layoutSheet(sheet, 6);
  assert.equal(layout.error, null);
  assert.equal(layout.columns, 3);
  assert.equal(layout.rows, 2);
  assert.equal(layout.pages, 1);
  const last = layout.page(0).at(-1);
  assert.ok(Math.abs(last.x - 66.5) < 1e-10);
  assert.equal(last.y, 37);
  assert.equal(layoutSheet({ ...sheet, right: 2.401 }, 6).columns, 2);
  assert.equal(layoutSheet({ ...sheet, bottom: 3.001 }, 6).rows, 1);
});

test("skip used slots once and keep copies together even across a page break", () => {
  const layout = layoutSheet({ ...defaultSheet, start: 23, copies: 3 }, 9);
  assert.equal(layout.error, null);
  assert.equal(layout.capacity, 24);
  assert.equal(layout.pages, 3);
  assert.deepEqual(layout.page(0), [
    { x: 75, y: 255, index: 0 },
    { x: 140, y: 255, index: 0 },
  ]);
  assert.deepEqual(layout.page(1)[0], { x: 10, y: 10, index: 0 });
  assert.deepEqual(layout.page(2), [{ x: 10, y: 10, index: 8 }]);
  const all = [0, 1, 2].flatMap(layout.page);
  assert.deepEqual(
    all.map((slot) => slot.index),
    Array.from({ length: 27 }, (_, i) => Math.floor(i / 3)),
  );
});

test("an empty selection never produces a blank page, large lists support random access", () => {
  const empty = layoutSheet({ ...defaultSheet, start: 24 }, 0);
  assert.equal(empty.pages, 0);
  assert.deepEqual(empty.page(0), []);
  const layout = layoutSheet(defaultSheet, 24_000_000_001);
  assert.deepEqual(layout.page(1_000_000_000), [
    { x: 10, y: 10, index: 24_000_000_000 },
  ]);
  for (const i of [-1, 0.5, NaN, layout.pages])
    assert.deepEqual(layout.page(i), []);
});

test("invalid inputs and impossible grids fail before generating slots", () => {
  for (const patch of [
    { format: "A9" },
    { format: "custom", customWidth: Infinity },
    { format: "custom", customHeight: 0 },
    { width: 0 },
    { width: 191 },
    { height: NaN },
    { height: 0.0001, gapY: 0 },
    { left: 200 },
    { right: -1 },
    { gapX: -1 },
    { gapY: Infinity },
    { bottom: NaN },
    { start: 0 },
    { start: 25 },
    { start: 1.1 },
    { copies: 0 },
    { copies: 2.1 },
    { copies: Number.MAX_SAFE_INTEGER },
  ]) {
    assert.ok(
      layoutSheet({ ...defaultSheet, ...patch }, 2).error,
      JSON.stringify(patch),
    );
  }
  for (const count of [-1, NaN, 0.5, Infinity])
    assert.ok(layoutSheet(defaultSheet, count).error);
});
