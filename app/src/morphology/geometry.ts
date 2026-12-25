import { Vector3 } from "three";
import type { Form } from "./forms.ts";

const signs = [-1, 1];
const vector = (x: number, y: number, z: number) => new Vector3(x, y, z);
const opposite = (v: Vector3) => [v, v.clone().negate()];
const cyclic = ({ x, y, z }: Vector3) => [
  vector(x, y, z),
  vector(z, x, y),
  vector(y, z, x),
];

// Jede Fläche begrenzt einen Halbraum n·p ≤ 1. Im kubischen System
// entsprechen die Richtungen der Normalen direkt den Miller-Indizes.
const cube = signs.flatMap((x) => cyclic(vector(x, 0, 0)));
const octahedron = signs.flatMap((x) =>
  signs.flatMap((y) => signs.map((z) => vector(x, y, z))),
);

function walls(sides: number) {
  return Array.from({ length: sides }, (_, i) => {
    const angle = (2 * Math.PI * i) / sides;
    return vector(Math.cos(angle), 0, Math.sin(angle));
  });
}

function prism(sides: number, halfHeight: number) {
  return [...walls(sides), ...opposite(vector(0, 1 / halfHeight, 0))];
}

function planes(form: Form): Vector3[] {
  switch (form) {
    case "cube":
      return cube;
    case "octahedron":
      return octahedron;
    case "tetrahedron":
      return octahedron.filter(({ x, y, z }) => x * y * z > 0);
    case "cuboctahedron":
      return [...cube, ...octahedron.map((v) => v.clone().multiplyScalar(0.5))];
    case "dodecahedron":
    case "pyritohedron":
      // {110} bzw. {210}: nur zyklische Permutationen, keine Vertauschung
      // von 2 und 1. So entstehen die zwölf unregelmäßigen Pyrit-Fünfecke.
      return signs.flatMap((x) =>
        signs.flatMap((y) =>
          cyclic(vector(form === "pyritohedron" ? 2 * x : x, y, 0)),
        ),
      );
    case "trapezohedron":
      return octahedron.flatMap(({ x, y, z }) => cyclic(vector(2 * x, y, z)));
    case "quartz":
    case "doubleQuartz":
    case "apatite":
    case "zircon": {
      // y ist die c-Achse. Neigungen nach a/c (Handbook of Mineralogy),
      // Prismenlänge und Abstände der Endflächen sind exemplarisch.
      const quartz = form === "quartz" || form === "doubleQuartz";
      const slope = quartz
        ? (Math.sqrt(3) * 4.9135) / (2 * 5.405)
        : form === "apatite"
          ? (Math.sqrt(3) * 9.3973) / (2 * 6.8782)
          : 6.607 / (Math.SQRT2 * 5.982);
      const sides = walls(form === "zircon" ? 4 : 6);
      // Bei Quarz bilden zwei unterschiedlich große, abwechselnde
      // Rhomboederflächen r und z die Spitze. Die Einzelspitze ist unten abgeschnitten.
      const ends = sides.flatMap(({ x, z }, i) => {
        const distance = slope + 1 + (quartz && i % 2 ? 0.16 : 0);
        const normal = vector(x, slope, z).divideScalar(distance);
        return form === "quartz" ? [normal] : opposite(normal);
      });
      if (form === "quartz") ends.push(vector(0, -slope / (1 + slope), 0));
      return [...sides, ...ends];
    }
    case "rhombohedron":
      // Calcit, {10-14} in der hexagonalen Strukturzelle.
      return walls(3).flatMap(({ x, z }) =>
        opposite(vector(x, (2 * Math.sqrt(3) * 4.9896) / 17.061, z)),
      );
    case "dipyramid":
      return walls(4).flatMap(({ x, z }) =>
        opposite(vector(x, 3.7845 / 9.5143, z)),
      );
    case "tablet":
      return prism(6, 0.36);
    case "hexagonal":
      return prism(6, 1.35);
    case "tetragonal":
      return prism(4, 1.5);
    case "orthorhombic":
    case "monoclinic":
    case "triclinic":
      return [
        vector(
          1,
          form === "orthorhombic" ? 0 : -0.32,
          form === "triclinic" ? 0.2 : 0,
        ),
        vector(0, 0.74, 0),
        vector(0, form === "triclinic" ? -0.35 : 0, 1.35),
      ].flatMap(opposite);
  }
}

// Schnittpunkte von je drei Ebenen im Inneren aller Halbräume ergeben
// die Ecken. Pro Fläche ordnen wir sie um den Mittelpunkt, ohne Hilfsdiagonalen.
export function crystal(form: Form) {
  const normals = planes(form);
  const vertices: Vector3[] = [];
  const epsilon = 1e-8;
  for (let i = 0; i < normals.length; i++) {
    for (let j = 0; j < i; j++) {
      for (let k = 0; k < j; k++) {
        const a = normals[i],
          b = normals[j],
          c = normals[k];
        const p = b.clone().cross(c);
        const det = a.dot(p);
        if (Math.abs(det) < epsilon) continue;
        p.add(c.clone().cross(a)).add(a.clone().cross(b)).divideScalar(det);
        if (normals.some((n) => n.dot(p) > 1 + epsilon)) continue;
        if (!vertices.some((v) => v.distanceToSquared(p) < epsilon ** 2))
          vertices.push(p);
      }
    }
  }
  const faces = normals.map((n) => {
    const indices = vertices.flatMap((v, i) =>
      Math.abs(n.dot(v) - 1) < epsilon ? [i] : [],
    );
    const center = indices
      .reduce((sum, i) => sum.add(vertices[i]), new Vector3())
      .divideScalar(indices.length);
    const normal = n.clone().normalize();
    const u = vertices[indices[0]].clone().sub(center).normalize();
    const v = normal.clone().cross(u);
    const angle = (i: number) => {
      const d = vertices[i].clone().sub(center);
      return Math.atan2(d.dot(v), d.dot(u));
    };
    indices.sort((a, b) => angle(a) - angle(b));
    return { normal, indices };
  });
  const radius = Math.max(...vertices.map((p) => p.length()));
  for (const p of vertices) p.divideScalar(radius);
  return { vertices, faces };
}
