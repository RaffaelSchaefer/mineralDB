import assert from "node:assert/strict";
import test from "node:test";
import {
  afterDelete,
  filterHistory,
  labelJob,
  listOrder,
  mouseDirection,
  pageEnabled,
  resultDirection,
  start,
  travel,
  visit,
} from "../src/navigation.ts";
import { getPrefs } from "../src/preferences.ts";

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
  const order = labelJob(ids, 4, selection);
  const labels = {
    ...list,
    page: "Etiketten",
    print: true,
    focus: order.ids[0],
  };
  assert.deepEqual(order, { ids: [4, 25], selected: true });
  assert.deepEqual(labelJob(ids, 10, new Set()), { ids, selected: false });
  assert.deepEqual(
    travel(visit(start(collection), labels), -1).current,
    collection,
  );
});

test("a full result list never starts a bulk label job implicitly, even after a search", () => {
  const ids = [12, 4, 17, 25];
  const empty = { ids: [], selected: false };
  assert.deepEqual(labelJob(ids, ids.length), empty);
  assert.deepEqual(labelJob(ids, ids.length, new Set()), empty);
  assert.deepEqual(labelJob([], 0), empty);
  assert.deepEqual(labelJob([], 4), empty);
  assert.deepEqual(labelJob(ids, ids.length, new Set(ids)), {
    ids,
    selected: true,
  });
  assert.deepEqual(labelJob(ids, 5, new Set([25, 4])), {
    ids: [4, 25],
    selected: true,
  });
  assert.deepEqual(listOrder(ids, new Set()), ids);
  assert.deepEqual(listOrder(ids, new Set([25, 4])), [4, 25]);
});

test("optional features default to enabled and older device preferences are preserved", (t) => {
  const original = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
  t.after(() => {
    if (original) Object.defineProperty(globalThis, "localStorage", original);
    else delete globalThis.localStorage;
  });
  let saved = null;
  Object.defineProperty(globalThis, "localStorage", {
    configurable: true,
    value: { getItem: (key) => (key === "prefs" ? saved : null) },
  });
  const fresh = getPrefs();
  for (const key of [
    "galleryEnabled",
    "mapEnabled",
    "labelsEnabled",
    "excelEnabled",
  ])
    assert.equal(fresh[key], true);
  assert.equal(fresh.language, "de");
  saved = JSON.stringify({ language: "en", size: 2 });
  assert.deepEqual(getPrefs(), { ...fresh, language: "en", size: 2 });
  saved = JSON.stringify({ language: "unknown", theme: "dark" });
  assert.deepEqual(getPrefs(), { ...fresh, theme: "dark" });
  saved = JSON.stringify({ theme: "dark", size: 2 });
  assert.deepEqual(getPrefs(), { ...fresh, theme: "dark", size: 2 });
  saved = JSON.stringify({
    mineralFacts: false,
    factFields: ["lapis", "lapis", "discard"],
  });
  assert.deepEqual(getPrefs(), {
    ...fresh,
    mineralFacts: false,
    factFields: ["lapis"],
  });
  saved = JSON.stringify({ factFields: [] });
  assert.deepEqual(getPrefs().factFields, []);
  saved = JSON.stringify({ labelsEnabled: false, excelEnabled: false });
  assert.deepEqual(getPrefs(), {
    ...fresh,
    labelsEnabled: false,
    excelEnabled: false,
  });
});

test("disabled pages disappear from both directions of navigation", () => {
  const settings = { ...list, page: "Einstellungen" };
  const photos = { ...list, page: "Fotos" };
  const labels = { ...list, page: "Etiketten" };
  const map = { ...list, page: "Fundstellenkarte" };
  const prefs = { ...getPrefs(), mapEnabled: false, labelsEnabled: false };
  const history = filterHistory(
    {
      past: [list, labels, map],
      current: settings,
      future: [photos, map, labels],
    },
    prefs,
  );
  assert.equal(travel(history, -1).current, list);
  assert.equal(travel(history, 1).current, photos);
  assert.equal(
    pageEnabled("Fotos", { ...prefs, galleryEnabled: false }),
    false,
  );
  assert.equal(pageEnabled("Papierkorb", prefs), true);
  assert.equal(pageEnabled("Einstellungen", prefs), true);
});

test("deleting a specimen clears its label preview without changing the map focus", () => {
  const selection = new Set([21, 33]);
  const collection = { ...list, selection };
  const labels = {
    ...list,
    page: "Etiketten",
    print: true,
    focus: 21,
  };
  const map = { ...list, page: "Fundstellenkarte", focus: 21 };
  const history = visit(visit(visit(start(map), labels), collection), {
    ...collection,
    id: 21,
  });
  const result = afterDelete(history, 21);
  assert.deepEqual([...result.current.selection], [33]);
  assert.equal(result.past[0].focus, 21);
  assert.equal(result.past[1].focus, null);
  assert.equal(result.past[1].print, true);
  assert.ok(selection.has(21));
});
