import assert from "node:assert/strict";
import test from "node:test";
import { alignField, corners, nudge } from "../src/labels/alignment.ts";

const box = { x: 10, y: 12.4, w: 20, h: 10 };
const axes = { axes: true, grid: 0, snap: true };
const grid = { axes: false, grid: 1, snap: true };
const other = { x: 56, y: 12, w: 20, h: 18 };

function drag(dx, dy, options = {}) {
  return alignField({
    box,
    dx,
    dy,
    bounds: { width: 500, height: 250 },
    sheet: { width: 60, height: 30 },
    others: [other],
    resizing: false,
    guides: axes,
    alt: false,
    ...options,
  });
}

test("center a field without pulling the untouched axis onto a nearby edge", () => {
  const result = drag(147, 0);
  assert.deepEqual(result.box, { ...box, x: 40 });
  assert.equal(result.vertical, 50);
  assert.equal(result.horizontal, undefined);
});

test("the attraction radius stays in pixels and Alt or disabling snap allows fine adjustments", () => {
  assert.equal(drag(145, 0).box.x, 39);
  assert.equal(drag(147, 0).box.x, 40);
  const zoom = { bounds: { width: 1000, height: 500 } };
  assert.equal(drag(294, 0, zoom).box.x, 39.4);
  for (const options of [{ alt: true }, { guides: { ...axes, snap: false } }]) {
    const result = drag(147, 0, options);
    assert.equal(result.box.x, 39.4);
    assert.equal(result.vertical, undefined);
  }
});

test("snap to adjacent edges and align centers of different-sized fields", () => {
  const result = drag(132, 10);
  assert.equal(result.box.x + result.box.w, other.x);
  assert.equal(result.box.y + result.box.h / 2, other.y + other.h / 2);
  assert.equal(result.vertical, other.x);
  assert.equal(result.horizontal, other.y + other.h / 2);
});

test("dragging the resize handle fixes the origin and aligns only its moving edges", () => {
  const result = drag(178, 18, { resizing: true });
  assert.equal(result.box.x, box.x);
  assert.equal(result.box.y, box.y);
  assert.equal(result.box.x + result.box.w, 66);
  assert.equal(result.box.y + result.box.h, 30);
  assert.equal(result.vertical, 66);
  assert.equal(result.horizontal, 30);
});

test("use millimeters for the grid even on a non-square label", () => {
  const options = {
    guides: grid,
    bounds: { width: 800, height: 600 },
    sheet: { width: 40, height: 30 },
    box: { x: 11, y: 27, w: 12, h: 10 },
  };
  const result = drag(14, 16, options);
  assert.deepEqual(result.box, { ...options.box, x: 12.5, y: 30 });
  const resized = drag(14, 16, { ...options, resizing: true });
  assert.equal(resized.box.x + resized.box.w, 25);
  assert.equal(resized.box.y + resized.box.h, 40);
  assert.equal(drag(14, 0, { ...options, alt: true }).box.x, 12.75);
});

test("alignment never moves a field beyond the label or below the minimum size", () => {
  assert.deepEqual(drag(999, -999).box, { ...box, x: 80, y: 0 });
  assert.deepEqual(drag(999, -999, { resizing: true }).box, {
    ...box,
    w: 90,
    h: 2,
  });
  assert.deepEqual(drag(0, 0).box, box);
});

test("all four corner handles keep the opposite corner fixed, also at the edges", () => {
  assert.deepEqual(corners, ["nw", "ne", "sw", "se"]);
  const initial = { x: 20, y: 25, w: 40, h: 30 };
  for (const corner of corners) {
    const west = corner.includes("w"),
      north = corner.includes("n");
    for (const delta of [15, -15, -500, 500]) {
      const { box: after } = drag(delta, delta, {
        resizing: corner,
        box: initial,
        alt: true,
      });
      assert.equal(west ? after.x + after.w : after.x, west ? 60 : 20);
      assert.equal(north ? after.y + after.h : after.y, north ? 55 : 25);
      assert.ok(
        after.x >= 0 &&
          after.y >= 0 &&
          after.x + after.w <= 100 &&
          after.y + after.h <= 100,
      );
      assert.ok(after.w >= 2 && after.h >= 2);
      if (delta === 15) {
        assert.equal(after.w, west ? 37 : 43);
        assert.equal(after.h, north ? 24 : 36);
      }
    }
  }
  const aligned = drag(-98, -61, { resizing: "nw", box: initial });
  assert.deepEqual(aligned.box, { x: 0, y: 0, w: 60, h: 55 });
  assert.equal(aligned.vertical, 0);
  assert.equal(aligned.horizontal, 0);
});

test("arrow keys move a tenth of a millimeter, Shift moves one, and neither can cross an edge", () => {
  for (const sheet of [
    { width: 25, height: 25 },
    { width: 55, height: 37 },
    { width: 123.4, height: 56.7 },
  ]) {
    for (const large of [true, false]) {
      const after = nudge(box, sheet, 1, -1, large);
      const step = large ? 1 : 0.1;
      assert.ok(
        Math.abs(((after.x - box.x) * sheet.width) / 100 - step) < 1e-10,
      );
      assert.ok(
        Math.abs(((box.y - after.y) * sheet.height) / 100 - step) < 1e-10,
      );
      assert.equal(after.w, box.w);
      assert.equal(after.h, box.h);
    }
    const edge = { x: 0, y: 85, w: 20, h: 15 };
    assert.deepEqual(nudge(edge, sheet, -1, 1, true), edge);
  }
});
