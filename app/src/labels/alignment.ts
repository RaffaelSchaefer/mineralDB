import type { Box } from "./design";

export const corners = ["nw", "ne", "sw", "se"] as const;
export type Corner = (typeof corners)[number];
export type Guides = { axes: boolean; grid: number; snap: boolean };
export type Alignment = { box: Box; vertical?: number; horizontal?: number };
type Size = { width: number; height: number };

// Positionen bleiben in Prozent. So hängt der Fangbereich nur vom Abstand
// auf dem Bildschirm ab, die Rasterweite dagegen vom gedruckten Maß.
export function alignField({
  box,
  resizing,
  dx,
  dy,
  bounds,
  sheet,
  others,
  guides,
  alt,
}: {
  box: Box;
  resizing: boolean | Corner;
  dx: number;
  dy: number;
  bounds: Size;
  sheet: Size;
  others: Box[];
  guides: Guides;
  alt: boolean;
}): Alignment {
  function axis(
    pos: "x" | "y",
    size: "w" | "h",
    delta: number,
    pixels: number,
    mm: number,
  ): [number, number, number?] {
    const start = box[pos],
      length = box[size];
    if (!delta || !pixels) return [start, length];
    const leading =
      typeof resizing === "string" &&
      resizing.includes(pos === "x" ? "w" : "n");
    const trailing = resizing && !leading;
    const min = trailing ? Math.min(2, 100 - start) : 0;
    const max = leading
      ? Math.max(0, start + length - 2)
      : 100 - (trailing ? start : length);
    const value = (trailing ? length : start) + (100 * delta) / pixels;
    const free = Math.min(max, Math.max(min, value));
    let best = free,
      line: number | undefined;
    let distance = ((guides.snap ? 4 : 0.5) * 100) / pixels;

    function consider(anchor: number, target: number) {
      const gap = Math.abs(target - (free + anchor));
      const result = target - anchor;
      if (gap > distance || result < min || result > max) return;
      distance = gap;
      line = target;
      best = result;
    }

    if (!alt && guides.axes) {
      const targets = [0, 50, 100];
      for (const other of others)
        targets.push(
          other[pos],
          other[pos] + other[size] / 2,
          other[pos] + other[size],
        );
      // Nur die gezogene Kante rastet ein. Die gegenüberliegende bleibt fest.
      for (const anchor of resizing
        ? [trailing ? start : 0]
        : [0, length, length / 2])
        for (const target of targets) consider(anchor, target);
    }
    // Feldkanten und Mittelachsen gehen dem Raster vor. Beim Verschieben
    // am Raster zählt die linke obere Ecke, beim Skalieren die bewegte Kante.
    if (!alt && line === undefined && guides.grid > 0) {
      const step = (guides.grid * 100) / mm;
      const anchor = trailing ? start : 0;
      consider(anchor, Math.round((free + anchor) / step) * step);
    }
    if (!guides.snap) best = free;
    if (leading) return [best, start + length - best, line];
    return trailing ? [start, best, line] : [best, length, line];
  }
  const [x, w, vertical] = axis("x", "w", dx, bounds.width, sheet.width);
  const [y, h, horizontal] = axis("y", "h", dy, bounds.height, sheet.height);
  return { box: { x, y, w, h }, vertical, horizontal };
}

export function nudge(
  box: Box,
  sheet: Size,
  dx: number,
  dy: number,
  large: boolean,
): Box {
  const step = large ? 1 : 0.1;
  return {
    ...box,
    x: Math.max(
      0,
      Math.min(100 - box.w, box.x + (dx * step * 100) / sheet.width),
    ),
    y: Math.max(
      0,
      Math.min(100 - box.h, box.y + (dy * step * 100) / sheet.height),
    ),
  };
}
