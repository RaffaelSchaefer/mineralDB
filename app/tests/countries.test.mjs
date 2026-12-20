import assert from "node:assert/strict";
import test from "node:test";
import { countryTotals, locationRule } from "../src/countries.ts";
import { start, visit, travel } from "../src/navigation.ts";

test("countries count every place once including manually located places", () => {
  const counts = countryTotals([
    { country: "USA", count: 2, lat: 33, lon: -112 },
    { country: "USA", count: 5, lat: null, lon: null },
    { country: "Kanada", count: 3 },
    { country: "", count: 1 },
  ]);
  assert.deepEqual(
    [...counts.values()],
    [
      { name: "USA", places: 2, count: 7 },
      { name: "Kanada", places: 1, count: 3 },
    ],
  );
});
test("country and place links open separate filters and preserve the map search", () => {
  assert.deepEqual(locationRule({ id: 42, country: "USA" }), {
    field: "place",
    value: "42",
    exclude: false,
  });
  assert.deepEqual(locationRule("USA"), {
    field: "country",
    value: "USA",
    exclude: false,
  });
  const map = { page: "Fundstellenkarte", countryQuery: "us" };
  const result = visit(start(map), {
    page: "Sammlung",
    filter: { rules: [locationRule("USA")] },
  });
  assert.equal(travel(result, -1).current.countryQuery, "us");
});
