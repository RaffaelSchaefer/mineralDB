import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import test from "node:test";
import { layoutPins, mapPoints, pinSize } from "../src/mapPoints.ts";

function place(name, count, lat = null, lon = null) {
  return { name, count, lat, lon };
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
      ["Binntal", 20, 2],
      ["Oberpfalz", 7, 1],
    ],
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
      [...counts].map(([name, count]) => place(name, count)),
    );
    assert.equal(points.length, 25);
    assert.equal(points.find((p) => p.name === "Schwarzwald").count, 1329);
    for (let z = 2; z <= 9; z += 0.1) {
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
        19354,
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
