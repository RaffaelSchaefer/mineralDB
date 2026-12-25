import { test } from "node:test";
import assert from "node:assert/strict";
import { Vector3 } from "three";
import { formNames, hasMorphology, modelFor } from "../src/morphology/forms.ts";
import { crystal } from "../src/morphology/geometry.ts";

test("Mineralmodelle haben Vorrang vor den Beispielen des Kristallsystems", () => {
  for (const [id, forms] of [
    ["Q50769", ["pyritohedron", "cube", "octahedron"]],
    ["Q43010", ["quartz", "doubleQuartz"]],
    ["Q102151", ["cube", "octahedron", "dodecahedron"]],
    ["Q1057174", ["cube", "octahedron", "dodecahedron"]],
  ]) {
    assert.equal(hasMorphology({ id }), true);
    assert.deepEqual(modelFor({ id }).forms, forms);
    assert.equal(modelFor({ id }).example, false);
  }
  for (const system of [
    "kubisch",
    "tetragonal",
    "trigonal",
    "hexagonal",
    "orthorhombisch",
    "monoklin",
    "triklin",
  ]) {
    const key = { id: "Q0", system };
    assert.equal(hasMorphology(key), true);
    assert.equal(modelFor(key).example, true);
    assert.equal(modelFor(key).forms.length, 1);
  }
  for (const system of [
    undefined,
    "amorph",
    "trigonal / hexagonal",
    "unbekannt",
  ]) {
    const key = { id: "Q0", system };
    assert.equal(hasMorphology(key), false);
    assert.equal(modelFor(key), undefined);
  }
});

test("Alle Modelle sind geschlossene konvexe Körper mit nach außen gerichteten Flächen", () => {
  for (const form of Object.keys(formNames)) {
    const { vertices, faces } = crystal(form);
    const edges = new Map();
    const radius = Math.max(...vertices.map((p) => p.length()));
    assert.ok(Math.abs(radius - 1) < 1e-8, form);
    for (const { indices, normal } of faces) {
      assert.ok(indices.length >= 3, form);
      const distance = normal.dot(vertices[indices[0]]);
      assert.ok(distance > 0, form);
      assert.ok(
        vertices.every((p) => normal.dot(p) <= distance + 1e-8),
        form,
      );
      for (let i = 0; i < indices.length; i++) {
        const a = indices[i];
        const b = indices[(i + 1) % indices.length];
        const c = indices[(i + 2) % indices.length];
        const ab = new Vector3().subVectors(vertices[b], vertices[a]);
        const ac = new Vector3().subVectors(vertices[c], vertices[a]);
        assert.ok(ab.cross(ac).dot(normal) > 0, form);
        assert.ok(Math.abs(normal.dot(vertices[a]) - distance) < 1e-8, form);
        const key = [a, b].sort((x, y) => x - y).join("-");
        edges.set(key, (edges.get(key) ?? 0) + 1);
      }
    }
    assert.ok(
      [...edges.values()].every((count) => count === 2),
      form,
    );
    assert.equal(vertices.length - edges.size + faces.length, 2, form);
  }
});

test("Pyritoeder {210} hat 12 unregelmäßige Fünfecke und 20 Ecken", () => {
  const { vertices, faces } = crystal("pyritohedron");
  assert.equal(vertices.length, 20);
  assert.equal(faces.length, 12);
  for (const { normal, indices } of faces) {
    const miller = normal
      .toArray()
      .map((n) => Math.round(Math.abs(n) * Math.sqrt(5)));
    assert.ok(["210", "102", "021"].includes(miller.join("")));
    assert.equal(indices.length, 5);
    const lengths = indices
      .map((v, i) => vertices[v].distanceTo(vertices[indices[(i + 1) % 5]]))
      .sort((a, b) => a - b);
    assert.ok(lengths[3] - lengths[0] < 1e-8);
    assert.ok(lengths[4] > lengths[3] + 0.1);
  }
});

test("Quarz hat sechs Prismenflächen und zwei alternierende Rhomboeder an jeder Spitze", () => {
  for (const form of ["quartz", "doubleQuartz"]) {
    const { faces } = crystal(form);
    assert.equal(faces.filter((f) => f.normal.y === 0).length, 6);
    for (const direction of form === "quartz" ? [1] : [1, -1]) {
      const cap = faces.filter((f) => f.normal.y * direction > 0);
      assert.equal(cap.length, 6);
      for (let i = 0; i < cap.length; i++) {
        assert.notEqual(cap[i].indices.length, cap[(i + 1) % 6].indices.length);
      }
    }
  }
});
