import assert from "node:assert/strict";
import test from "node:test";
import { planSheet } from "../src/labels/packing.ts";
import { defaultSheet, layoutSheet } from "../src/labels/sheet.ts";

const sheet = { ...defaultSheet, width: 40, height: 30, gapX: 0, gapY: 0 };

// Check the actual physical footprints and sequence, independent of the planner.
function check(plan, paper, count, overrides) {
  assert.equal(plan.error, null);
  const eps = 1e-8;
  let next = 0;
  for (let i = 0; i < plan.pages; i++) {
    const placed = [];
    for (const slot of plan.page(i)) {
      const { x, y, width, height, rotated, index } = slot;
      assert.equal(index, Math.floor(next++ / paper.copies));
      const size = overrides?.get(index) ?? paper;
      assert.equal(width, size.width);
      assert.equal(height, size.height);
      const right = x + (rotated ? height : width);
      const bottom = y + (rotated ? width : height);
      assert.ok(
        x >= paper.left - eps && right <= plan.width - paper.right + eps,
      );
      assert.ok(
        y >= paper.top - eps && bottom <= plan.height - paper.bottom + eps,
      );
      for (const rect of placed)
        assert.ok(
          x >= rect.right + paper.gapX - eps ||
            right + paper.gapX <= rect.x + eps ||
            y >= rect.bottom + paper.gapY - eps ||
            bottom + paper.gapY <= rect.y + eps,
        );
      placed.push({ x, y, right, bottom });
    }
    assert.ok(placed.length);
  }
  assert.equal(next, count * paper.copies);
  assert.deepEqual(plan.page(plan.pages), []);
}

test("manual printing preserves gaps, used slots and copies and rejects conflicting sizes", () => {
  const s = { ...sheet, gapX: 5, gapY: 5, start: 17, copies: 3 };
  const expected = layoutSheet(s, 42);
  const manual = planSheet(s, 42, "manual", new Map([[0, sheet]]));
  assert.equal(manual.pages, expected.pages);
  for (let i = 0; i < manual.pages; i++)
    assert.deepEqual(manual.page(i), expected.page(i));
  assert.match(
    planSheet(s, 42, "manual", new Map([[2, { width: 25, height: 25 }]])).error,
    /Einzelgrößen/,
  );
});

test("straight cuts use flush grids with measured box dimensions and rotate the page when useful", () => {
  for (const [width, height, capacity] of [
    [25, 25, 77],
    [40, 30, 36],
    [55, 37, 25],
  ]) {
    const s = { ...sheet, width, height, start: 19 };
    const plan = planSheet(s, capacity + 1, "cut");
    check(plan, s, capacity + 1);
    assert.ok(plan.optimized && !plan.mixed);
    assert.equal(plan.capacity, capacity);
    assert.equal(plan.columns * plan.rows, capacity);
    assert.equal(plan.landscape, width === 55);
    const slots = plan.page(0);
    assert.equal(slots[0].x, s.left);
    assert.equal(slots[0].y, s.top);
    assert.equal(slots[1].x - slots[0].x, width);
    assert.equal(slots[plan.columns].y - slots[0].y, height);
  }
});

test("a turned strip saves paper only when it reduces the number of pages", () => {
  const s = { ...sheet, copies: 2 };
  assert.equal(planSheet(s, 21, "cut").pages, 2);
  const packed = planSheet(s, 21, "paper");
  check(packed, s, 21);
  assert.equal(packed.pages, 1);
  assert.ok(packed.mixed);
  assert.equal(packed.page(0).filter((slot) => slot.rotated).length, 6);
  assert.equal(planSheet(s, 18, "paper").mixed, false);
  assert.equal(planSheet(s, 22, "paper").mixed, false);
});

test("automatic grids use exact gaps only between labels, with no trailing space", () => {
  const s = {
    ...sheet,
    format: "custom",
    customWidth: 102,
    customHeight: 75,
    width: 25,
    height: 25,
    gapX: 3.5,
    gapY: 5,
  };
  for (const mode of ["cut", "paper"]) {
    const plan = planSheet(s, 7, mode);
    check(plan, s, 7);
    assert.equal(plan.capacity, 6);
    assert.equal(plan.pages, 2);
    assert.equal(plan.page(0)[5].x, 67);
    assert.equal(plan.page(0)[5].y, 40);
    assert.equal(plan.page(1)[0].x, s.left);
    assert.equal(plan.page(1)[0].y, s.top);
    assert.ok(planSheet({ ...s, gapX: 3.501 }, 7, mode).capacity < 6);
  }
});

test("horizontal and vertical turned strips keep the gutters on the paper axes", () => {
  for (const [gapX, gapY] of [
    [1, 2],
    [2, 1],
  ]) {
    const s = { ...sheet, gapX, gapY };
    const plan = planSheet(s, 40, "paper");
    check(plan, s, 40);
    assert.equal(planSheet(s, 40, "cut").pages, 2);
    assert.equal(plan.pages, 1);
    assert.ok(plan.mixed);
    assert.equal(plan.landscape, gapX < gapY);
  }
});

test("mixed sizes keep copies together with asymmetric margins and fractional measurements", () => {
  const s = {
    ...sheet,
    format: "custom",
    customWidth: 131.5,
    customHeight: 183,
    top: 4,
    bottom: 8,
    left: 7.5,
    right: 12,
    gapX: 2.25,
    gapY: 3.5,
    copies: 3,
  };
  const overrides = new Map([
    [0, { width: 25, height: 25 }],
    [1, { width: 55, height: 37 }],
    [7, { width: 52.25, height: 29.9 }],
    [17, { width: 25, height: 25 }],
  ]);
  const cut = planSheet(s, 18, "cut", overrides);
  const compact = planSheet(s, 18, "paper", overrides);
  for (const plan of [cut, compact]) {
    check(plan, s, 18, overrides);
    assert.ok(plan.mixed && plan.pages > 1);
  }
  assert.ok(compact.pages <= cut.pages);
});

test("invalid gaps fail, very large gaps still allow one label per page", () => {
  const mixed = new Map([[1, { width: 55, height: 37 }]]);
  for (const mode of ["paper", "cut"]) {
    for (const gap of [-1, NaN, Infinity]) {
      assert.match(
        planSheet({ ...sheet, gapX: gap }, 3, mode).error,
        /Abstände/,
      );
      assert.match(
        planSheet({ ...sheet, gapY: gap }, 3, mode, mixed).error,
        /Abstände/,
      );
    }
    const s = { ...sheet, gapX: 500, gapY: 500 };
    for (const overrides of [undefined, mixed]) {
      const plan = planSheet(s, 3, mode, overrides);
      check(plan, s, 3, overrides);
      assert.equal(plan.pages, 3);
    }
  }
});

test("reject impossible dimensions and excessive counts before packing", () => {
  for (const mode of ["paper", "cut"]) {
    for (const width of [NaN, -2, Infinity, 700])
      assert.ok(
        planSheet(sheet, 3, mode, new Map([[2, { width, height: 25 }]])).error,
      );
    assert.ok(
      planSheet({ ...sheet, width: -1 }, 3, mode, new Map([[0, sheet]])).error,
    );
    assert.ok(planSheet(sheet, 150001, mode).error);
    assert.equal(planSheet(sheet, 0, mode).pages, 0);
    const plan = planSheet(
      sheet,
      55671,
      mode,
      new Map([[2, { width: 25, height: 25 }]]),
    );
    assert.equal(plan.page(plan.pages - 1).at(-1).index, 55670);
  }
});
