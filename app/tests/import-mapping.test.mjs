import test from "node:test";
import assert from "node:assert/strict";
import { suggestions, reorder } from "../src/importMapping.ts";

test("reordering a locality keeps other fields, skipped columns and the original indices", () => {
  const suggested = suggestions({
    columns: ["place", "mineral", "place", "skip", "place", "value"].map(
      (target) => ({ target }),
    ),
    currency: "DM",
  });
  const selected = { ...suggested, separators: { place: " / " } };
  const moved = reorder(selected, 4, 0);
  assert.deepEqual(
    moved.columns.map((c) => c.index),
    [4, 1, 0, 3, 2, 5],
  );
  assert.deepEqual(
    moved.columns.map((c) => c.target),
    selected.columns.map((c) => c.target),
  );
  assert.equal(moved.currency, "DM");
  assert.equal(moved.separators.place, " / ");
  assert.deepEqual(reorder(moved, 4, 2), selected);
  assert.deepEqual(
    selected.columns.map((c) => c.index),
    [0, 1, 2, 3, 4, 5],
  );
});
