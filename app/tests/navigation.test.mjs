import assert from "node:assert/strict";
import test from "node:test";
import {
  afterDelete,
  labelJob,
  mouseDirection,
  resultDirection,
  start,
  travel,
  visit,
} from "../src/navigation.ts";

const list = {
  page: "Sammlung",
  filter: { q: "quarz", rules: [], sort: "photo", desc: true, photos: false },
  scroll: 900,
  focus: null,
};
const detail = { ...list, id: 21 };

test("side buttons and arrow keys have separate directions", () => {
  assert.deepEqual([0, 1, 2, 3, 4].map(mouseDirection), [
    undefined,
    undefined,
    undefined,
    -1,
    1,
  ]);
  assert.deepEqual(
    ["ArrowLeft", "ArrowUp", "ArrowRight", "ArrowDown", "Enter"].map(
      resultDirection,
    ),
    [-1, -1, 1, 1, undefined],
  );
});

test("back and forward keep the results, scroll position and last viewed specimen", () => {
  const opened = visit(start(list), detail);
  const back = travel(opened, -1);
  assert.deepEqual(back.current, { ...list, anchor: 21 });
  assert.equal(travel(back, 1).current, detail);
  assert.equal(travel(back, -1), back);
  const changed = visit(back, { ...list, page: "Fotos" });
  assert.equal(travel(changed, 1), changed);
  assert.deepEqual(travel(changed, -1).current, back.current);
});

test("discard every link to a deleted specimen, also across different views", () => {
  const photos = { ...list, page: "Fotos" };
  const again = visit(visit(visit(start(list), detail), photos), {
    ...photos,
    id: 21,
  });
  const result = afterDelete(again, 21);
  assert.equal(result.current.page, "Fotos");
  assert.equal(result.current.id, undefined);
  assert.deepEqual(result.past, [list]);
  assert.deepEqual(result.future, []);
});

test("a detail at the start of a truncated history still returns to its list", () => {
  const first = start(detail);
  assert.equal(travel(first, -1).current.id, undefined);
  assert.equal(afterDelete(first, detail.id).current.id, undefined);
});

test("label jobs keep list order, and back keeps selection, filter and scroll", () => {
  const selection = new Set([25, 4]);
  const ids = [12, 4, 17, 25];
  const collection = { ...list, selection };
  const labels = { ...list, page: "Etiketten", job: labelJob(ids, selection) };
  assert.deepEqual(labels.job, { ids: [4, 25], selected: true });
  assert.deepEqual(labelJob(ids, new Set()), { ids, selected: false });
  assert.deepEqual(
    travel(visit(start(collection), labels), -1).current,
    collection,
  );
});

test("deleting a selected specimen also removes it from older label jobs", () => {
  const selection = new Set([21, 33]);
  const collection = { ...list, selection };
  const labels = {
    ...list,
    page: "Etiketten",
    job: labelJob([21, 33], selection),
  };
  const history = visit(visit(start(labels), collection), {
    ...collection,
    id: 21,
  });
  const result = afterDelete(history, 21);
  assert.deepEqual([...result.current.selection], [33]);
  assert.deepEqual(result.past[0].job.ids, [33]);
  assert.ok(selection.has(21));
});
