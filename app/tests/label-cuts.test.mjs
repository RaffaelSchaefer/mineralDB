import assert from "node:assert/strict";
import test from "node:test";
import { cutMarks, rulerMarks } from "../src/labels/cuts.ts";
import { cropMarks } from "../src/labels/design.ts";
import { defaultSheet, layoutSheet } from "../src/labels/sheet.ts";

test("manual sheets keep their corner marks on occupied slots only", () => {
  const sheet = { ...defaultSheet, start: 23 };
  const layout = layoutSheet(sheet, 3);
  const corners = cropMarks(sheet);
  assert.deepEqual(cutMarks(sheet, layout, 0), [
    { ...corners, x: 75, y: 255 },
    { ...corners, x: 140, y: 255 },
  ]);
  assert.deepEqual(cutMarks(sheet, layout, 1), [{ ...corners, x: 10, y: 10 }]);
  assert.deepEqual(cutMarks(sheet, layout, 2), []);
});

function lines(slots, width = 210, height = 297) {
  const layout = { optimized: true, width, height, page: () => slots };
  const marks = cutMarks(defaultSheet, layout, 0);
  return marks.flatMap((mark) => {
    assert.equal(mark.kind, "path");
    assert.deepEqual([mark.x, mark.y, mark.scale], [0, 0, 1]);
    return mark.d.split(/(?=M)/);
  });
}

test("optimized grids draw uninterrupted cuts with short extensions into the margins", () => {
  assert.deepEqual(lines([]), []);
  assert.deepEqual(
    lines([
      { x: 70, y: 40 },
      { x: 10, y: 10 },
      { x: 70, y: 10 },
      { x: 10, y: 40 },
    ]),
    [
      "M8 10H132",
      "M8 40H132",
      "M8 70H132",
      "M10 8V72",
      "M70 8V72",
      "M130 8V72",
    ],
  );
});

test("aligned cuts span empty 3 mm gutters with a cut on each side", () => {
  const slots = [10, 43].flatMap((y) => [10, 73].map((x) => ({ x, y })));
  assert.deepEqual(lines(slots), [
    "M8 10H135",
    "M8 40H135",
    "M8 43H135",
    "M8 73H135",
    "M10 8V75",
    "M70 8V75",
    "M73 8V75",
    "M133 8V75",
  ]);
});

test("rotated labels can have a horizontal gap but share their row edges", () => {
  const slots = [10, 70].flatMap((y) =>
    [10, 41.5].map((x) => ({ x, y, rotated: true })),
  );
  assert.deepEqual(lines(slots), [
    "M8 10H73.5",
    "M8 70H73.5",
    "M8 130H73.5",
    "M10 8V132",
    "M40 8V132",
    "M41.5 8V132",
    "M71.5 8V132",
  ]);
});

test("guides and extensions never run through a thin label between rows", () => {
  const slots = [10, 31.5].flatMap((y) =>
    [10, 33].map((x) => ({ x, y, width: 20, height: 20 })),
  );
  // Only 0.25 mm of clearance above and below the rotated label.
  slots.push({ x: 10, y: 30.25, width: 1, height: 43, rotated: true });
  assert.deepEqual(
    lines(slots).filter((line) => line.includes("V")),
    [
      "M10 8V53.5",
      "M30 8V30",
      "M30 31.5V53.5",
      "M33 8V30",
      "M33 31.5V53.5",
      "M53 8V53.5",
    ],
  );
});

test("T-junctions end at both sides of a rotated label without crossing it", () => {
  const square = { width: 20, height: 20 };
  assert.deepEqual(
    lines([
      { ...square, x: 10, y: 10 },
      { ...square, x: 30, y: 10 },
      { x: 10, y: 30, width: 10, height: 40, rotated: true },
      { ...square, x: 10, y: 40 },
      { ...square, x: 30, y: 40 },
    ]),
    [
      "M8 10H52",
      "M8 30H52",
      "M8 40H52",
      "M8 60H52",
      "M10 8V62",
      "M30 8V30",
      "M30 40V62",
      "M50 8V62",
    ],
  );
});

test("rounding merges decimal edges and clips extensions to the paper", () => {
  assert.deepEqual(
    lines(
      [
        { x: 1.1, y: 1, width: 3.2, height: 18 },
        { x: 4.3, y: 1, width: 14.7, height: 18 },
      ],
      20,
      20,
    ),
    ["M0 1H20", "M0 19H20", "M1.1 0V20", "M4.3 0V20", "M19 0V20"],
  );
});

test("10,000 adjoining labels need just 101 cuts in each direction", () => {
  const slots = Array.from({ length: 10_000 }, (_, i) => ({
    x: (i % 100) + 10,
    y: Math.floor(i / 100) + 10,
    width: 1,
    height: 1,
  }));
  assert.equal(lines(slots).length, 202);
  const spaced = slots.map((slot) => ({
    ...slot,
    x: 4 * slot.x,
    y: 4 * slot.y,
  }));
  assert.equal(lines(spaced, 450, 450).length, 400);
});

test("the 50 mm scale check uses a free margin and clears the crop marks", () => {
  const paper = { width: 210, height: 297 };
  const flush = { ...defaultSheet, top: 0, bottom: 0, left: 0, right: 0 };
  assert.deepEqual(rulerMarks(flush, paper), []);
  assert.deepEqual(rulerMarks(defaultSheet, { width: 55, height: 55 }), []);
  for (const margin of ["top", "bottom", "left", "right"]) {
    const [line, caption] = rulerMarks({ ...flush, [margin]: 9 }, paper);
    assert.equal(line.scale, 1);
    const horizontal = margin === "top" || margin === "bottom";
    assert.ok(line.d.startsWith(horizontal ? "M0 0H50" : "M0 0V50"));
    if (horizontal) {
      assert.equal(caption.text, "50 mm");
      assert.equal(line.y, margin === "top" ? 5 : 292);
      assert.ok(line.x > 0 && line.x + 50 < paper.width);
    } else {
      assert.equal(caption, undefined);
      assert.equal(line.x, margin === "left" ? 5 : 205);
      assert.ok(line.y > 0 && line.y + 50 < paper.height);
    }
  }
});
