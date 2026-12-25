import assert from "node:assert/strict";
import test from "node:test";
import { alignField } from "../src/labels/alignment.ts";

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
