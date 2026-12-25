import assert from "node:assert/strict";
import test from "node:test";
import { setLanguage } from "../src/i18n.ts";
import {
  coordinateLabel,
  formatCoordinates,
  parseCoordinates,
} from "../src/coordinates.ts";

test("saved labels use German hemispheres and keep a readable precision", () => {
  assert.equal(coordinateLabel(46.369999999, 8.19), "46,37° N, 8,19° O");
  assert.deepEqual(parseCoordinates(coordinateLabel(-46.36, -8.19)), {
    lat: -46.36,
    lon: -8.19,
  });
});

test("changing language updates coordinate labels without affecting pasted or stored values", (ctx) => {
  ctx.after(() => setLanguage("de"));
  const coords = { lat: -46.36, lon: 8.19 };
  const german = formatCoordinates(coords.lat, coords.lon);
  setLanguage("en");
  assert.equal(coordinateLabel(coords.lat, coords.lon), "46.36° S, 8.19° E");
  assert.equal(formatCoordinates(coords.lat, coords.lon), "-46.36, 8.19");
  assert.deepEqual(parseCoordinates(german), coords);
  const precise = { lat: 46.36782635984537, lon: 0.0000000987654321 };
  const english = formatCoordinates(precise.lat, precise.lon);
  assert.deepEqual(parseCoordinates(english), precise);
  setLanguage("de");
  assert.deepEqual(parseCoordinates(english), precise);
  assert.equal(coordinateLabel(coords.lat, coords.lon), "46,36° S, 8,19° O");
});

test("decimal pairs accept German input and pasted map coordinates", () => {
  for (const text of [
    "46,36; 8,19",
    "46,36 8,19",
    "46,36, 8,19",
    "46.36,8.19",
    " 46.36, 8.19 ",
    "46.36\n8.19",
    "46,36° N 8,19° O",
    "N46,36E8,19",
    "n 46.36° e 8.19°",
    "+46.36; +8.19",
  ]) {
    assert.deepEqual(parseCoordinates(text), { lat: 46.36, lon: 8.19 }, text);
  }
});

test("degrees, minutes and seconds accept typographic primes, both hemisphere positions and decimal minutes", () => {
  for (const text of [
    "46°21′36″N 8°11′24″E",
    "46°21′36″N8°11′24″O",
    "N46°21'36\" E8°11'24\"",
    "46° 21' 36'' N, 008° 11' 24'' O",
    "46° 21,6′ N; 8° 11,4′ O",
    "N 46° 21.6' E 008° 11.4'",
  ]) {
    const result = parseCoordinates(text);
    assert.ok(result && Math.abs(result.lat - 46.36) < 1e-12, text);
    assert.ok(result && Math.abs(result.lon - 8.19) < 1e-12, text);
  }
});

test("southern and western coordinates, zero and boundaries preserve signs", () => {
  assert.deepEqual(parseCoordinates("0; 0"), { lat: 0, lon: 0 });
  assert.deepEqual(parseCoordinates("90, 180"), { lat: 90, lon: 180 });
  assert.deepEqual(parseCoordinates("−90, -180"), { lat: -90, lon: -180 });
  assert.deepEqual(parseCoordinates("12°30′S 45°15′W"), {
    lat: -12.5,
    lon: -45.25,
  });
  assert.deepEqual(parseCoordinates("S 0,5° W 10,1°"), {
    lat: -0.5,
    lon: -10.1,
  });
});

test("a single number, ambiguous input, stray text and out-of-range values are rejected", () => {
  for (const text of [
    "",
    "46",
    "46,36",
    "46,36°",
    "46,36,8",
    "N46,36,8E",
    "N46,36,800E",
    "46,36;",
    "46.36,",
    "46, 8, 29",
    "46.36 8.19 432",
    "46,,8",
    "46.3°? 8.2°",
    "Grube 46.36, 8.19",
    "46.36, 8.19 Schweiz",
    "1e2; 8",
    "NaN; 1",
    "91; 0",
    "0 -181",
    "-90,0001; 0",
    "0; 180.0001",
    "90° 1' N; 0° E",
    "0° N 180° 0' 1\" O",
    "46°60′N 8°E",
    "46°35′60″N 8°O",
    "46.5°30′ 8°",
    "46°20.5′30″ 8°",
    "46° E 8° N",
    "46 S 8 S",
    "N 46 S 8 E",
    "-46 N 8 E",
    "46 N +8 W",
  ]) {
    assert.equal(parseCoordinates(text), undefined, text);
  }
});

test("editable decimal coordinates round-trip without losing precision", () => {
  assert.equal(formatCoordinates(46.36, 8.19), "46,36; 8,19");
  for (const [lat, lon] of [
    [0, 0],
    [90, -180],
    [-0.0000000123456789, 0.0000000987654321],
    [46.36782635984537, 8.196538149625878],
  ]) {
    assert.deepEqual(parseCoordinates(formatCoordinates(lat, lon)), {
      lat,
      lon,
    });
  }
});
