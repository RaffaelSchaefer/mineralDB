import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import test from "node:test";
import {
  displayPosition,
  layoutPins,
  mapPoints,
  pinSize,
} from "../src/mapPoints.ts";
import countries from "../src-tauri/src/countries.json" with { type: "json" };

function place(name, count, lat = null, lon = null, country = "") {
  return { name, count, lat, lon, country };
}

test("counts specimens once, favouring the most specific area", () => {
  const { areas } = mapPoints([
    place("Grube Lengenbach, Binntal, Wallis", 12),
    place("BINNTAL, Schweiz", 8),
    place("Oberpfalz", 7),
    place("Sachsen-Anhalt", 50),
    place("Niedersachsen", 35),
    place("Ligurien", 20),
    place("unbekannt", 11),
  ]);
  assert.deepEqual(
    areas.map((a) => [a.name, a.count, a.places.length]),
    [
      ["Sachsen-Anhalt", 50, 1],
      ["Niedersachsen", 35, 1],
      ["Binntal", 20, 2],
      ["Oberpfalz", 7, 1],
    ],
  );
});

test("the map can place every catalogue country, even without a country in the name", () => {
  const names = new Set(Object.values(countries));
  const { areas } = mapPoints(
    [...names].map((country) => place("Mine", 1, null, null, country)),
  );
  assert.deepEqual(new Set(areas.map((a) => a.name)), names);
  for (const {
    position: [lon, lat],
    exact,
  } of areas) {
    assert.ok(Math.abs(lat) < 90 && Math.abs(lon) <= 180);
    assert.equal(exact, false);
  }
});

test("estimates across continents prefer matching states and regions over country labels", () => {
  const { areas, exact } = mapPoints([
    place("Tsumeb, NAMIBIA", 3),
    place("Erongo", 4, null, null, "Namibia"),
    place("Queensland, Australien", 5),
    place("Minas Gerais, Brazil", 6),
    place("Ontario, Kanada", 7),
    place("New Mexico", 8),
    place("Chihuahua, Mexico", 9),
    place("Wallis, China", 10),
    place("Rajasthan, Indien", 11),
    place("Attika Griechenland", 12),
    place("Tsumeb, Namibia", 13, -19.2, 17.7),
    place("Vancouver Island", 14),
    place("Japanit", 15),
  ]);
  assert.deepEqual(
    areas.map((p) => [p.name, p.count]),
    [
      ["Griechenland", 12],
      ["Indien", 11],
      ["China", 10],
      ["Mexiko", 9],
      ["New Mexico", 8],
      ["Namibia", 7],
      ["Ontario", 7],
      ["Minas Gerais", 6],
      ["Queensland", 5],
    ],
  );
  const namibia = areas.find((p) => p.name === "Namibia");
  assert.equal(namibia.places.length, 2);
  const [lon, lat] = namibia.position;
  assert.ok(lon > 11 && lon < 26 && lat < -16 && lat > -29);
  assert.deepEqual(
    exact.map((p) => p.position),
    [[17.7, -19.2]],
  );
});

test("saved coordinates replace the estimate without changing the source", () => {
  const estimated = Object.freeze(place("A, Schwarzwald", 3));
  const saved = place("B, Schwarzwald", 89, 47.8, 8.1);
  const { areas, exact } = mapPoints([estimated, saved, place("C", 1, 0, 0)]);
  assert.equal(areas[0].count, 3);
  assert.deepEqual(
    exact.map((p) => p.position),
    [
      [8.1, 47.8],
      [0, 0],
    ],
  );
  assert.equal(exact[0].count, 89);
  assert.equal(estimated.lat, null);
});

test("points remain visible across the date line in both directions", () => {
  assert.deepEqual(displayPosition([-172, -14], 178), [188, -14]);
  assert.deepEqual(displayPosition([178, -18], -172), [-182, -18]);
  assert.deepEqual(displayPosition([178, -18], 0), [178, -18]);
});

test("a growing cluster absorbs overlapping neighbours and splits on zoom", () => {
  const { points } = mapPoints([
    place("A", 1, 0, 0),
    place("B", 1, 0, 36),
    place("C", 5000, 0, 1),
  ]);
  const draw = (scale) =>
    layoutPins(points, ([x]) => ({ x: x * scale, y: 0 }), 5);
  const merged = draw(1);
  assert.equal(merged.length, 1);
  assert.equal(merged[0].count, 5002);
  assert.equal(merged[0].points.length, 3);
  assert.equal(draw(100).length, 3);
});

const source = new URL(
  "../../dataset/mineral_data_german_211119.json",
  import.meta.url,
);
test(
  "original collection retains its totals at every zoom",
  { skip: !existsSync(source) },
  () => {
    const counts = new Map();
    for (const { Fundort } of JSON.parse(readFileSync(source, "utf8"))) {
      const name = Fundort?.trim();
      if (name) counts.set(name, (counts.get(name) ?? 0) + 1);
    }
    const { points } = mapPoints(
      [...counts].map(([name, count]) => {
        const last = name
          .split(",")
          .map((part) => part.trim())
          .filter(Boolean)
          .at(-1);
        return place(name, count, null, null, countries[last]);
      }),
    );
    assert.equal(points.length, 203);
    assert.equal(points.find((p) => p.name === "Schwarzwald").count, 1329);
    for (let z = 0; z <= 9; z += 0.1) {
      const scale = (512 * 2 ** z) / 360;
      const pins = layoutPins(
        points,
        ([lon, lat]) => ({
          x: lon * scale,
          y:
            ((-Math.asinh(Math.tan((lat * Math.PI) / 180)) * 180) / Math.PI) *
            scale,
        }),
        z,
      );
      assert.equal(
        pins.reduce((sum, p) => sum + p.count, 0),
        34332,
      );
      for (const [i, a] of pins.entries()) {
        for (const b of pins.slice(i + 1)) {
          const distance = Math.hypot(a.x - b.x, a.y - b.y);
          assert.ok(distance >= (pinSize(a.count) + pinSize(b.count)) / 2);
        }
      }
    }
  },
);
