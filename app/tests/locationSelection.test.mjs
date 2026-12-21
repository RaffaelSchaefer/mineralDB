import assert from "node:assert/strict";
import test from "node:test";
import {
  checked,
  groupResults,
  prepareSelection,
  selectMines,
  tally,
  unlocated,
} from "../src/locationSelection.ts";

const mine = {
  source: "https://www.wikidata.org/wiki/Q1",
  name: "Grube König",
  type: "Abbaustelle",
  lat: 49,
  lon: 9,
};
const city = {
  ...mine,
  source: "https://www.geonames.org/2",
  name: "Talstadt",
  type: "Siedlung",
  lon: 9.11,
};
function result(id, name, count, kind, point = mine) {
  const place = {
    id,
    name,
    count,
    lat: null,
    lon: null,
    country: "Deutschland",
  };
  return { place, match: kind && { kind, point } };
}
const first = result(1, "Grube König, Talstadt", 7, "mine");
const variant = result(2, "Silbergrube König 2003, Talstadt", 4, "mine", {
  ...mine,
});
const ambiguous = result(3, "König, Talstadt", 5, "review");
ambiguous.match.alternative = city;
const vicinity = result(4, "Halde, Talstadt", 2, "nearby", city);
const town = result(5, "Talstadt", 3, "locality", city);
const missing = result(6, "ohne Ort", 1);
const rows = [first, variant, ambiguous, vicinity, town, missing];

test("group only supported mine matches at the very same source and coordinates", () => {
  const other = result(7, "Grube König, Südstadt", 1, "mine", {
    ...mine,
    lat: 50,
  });
  const groups = groupResults([...rows, other], "mine", "", new Map());
  assert.deepEqual(
    groups.map((g) => g.count),
    [11, 1],
  );
  assert.equal(groups[0].rows.length, 2);
  assert.deepEqual(tally(rows), {
    mine: 2,
    locality: 1,
    review: 1,
    nearby: 1,
    missing: 1,
  });
  assert.equal(
    groupResults(rows, "missing", "", new Map())[0].rows[0],
    missing,
  );
  assert.equal(groupResults(rows, "mine", "konig", new Map())[0].count, 11);
});

test("filtered selection excludes hidden aliases and supports partial deselection", () => {
  const found = groupResults(rows, "mine", "2003", new Map());
  const partial = selectMines(new Map(), found[0].rows, true);
  assert.deepEqual([...partial.keys()], [2]);
  assert.equal(checked([first, variant], partial), "mixed");
  assert.equal(checked([first], partial), false);
  assert.equal(checked([variant], partial), true);
  const all = selectMines(partial, rows, true);
  assert.deepEqual([...all.keys()], [2, 1]);
  assert.deepEqual(selectMines(all, [first], false), partial);
  assert.equal(groupResults(rows, "selected", "", partial)[0].count, 4);
  assert.equal(prepareSelection(rows, all).specimens, 11);
});

test("only explicit choices can add localities or an alternative, never surroundings or unrelated points", () => {
  const selected = new Map([
    [1, city],
    [3, city],
    [4, city],
    [5, city],
    [6, city],
  ]);
  const batch = prepareSelection(rows, selected);
  assert.deepEqual(
    batch.locations.map((p) => p.id),
    [3, 5],
  );
  assert.equal(batch.specimens, 8);
  assert.equal(batch.mines, 0);
  assert.deepEqual(batch.locations[0], {
    id: 3,
    name: ambiguous.place.name,
    source: city.source,
    kind: "review",
    lat: city.lat,
    lon: city.lon,
  });
});

test("existing positions including zero never enter scan or batch", () => {
  const changed = { ...first, place: { ...first.place, lat: 0, lon: 0 } };
  const half = { ...variant.place, lon: 1 };
  assert.deepEqual(unlocated([changed.place, half, missing.place]), [
    missing.place,
  ]);
  const selected = selectMines(new Map(), rows, true);
  assert.deepEqual(prepareSelection([changed], selected).locations, []);
});
