import { cropMarks, type Mark } from "./design.ts";
import type { Sheet, SheetLayout } from "./sheet";

type Edge = [line: number, start: number, end: number];

// Benachbarte Kanten können durch die Rechnung mit Dezimalmaßen minimal
// voneinander abweichen. Nur die Schnittlinien runden, nicht das Layout.
const mm = (value: number) => Math.round(value * 1e6) / 1e6;

function guides(edges: Edge[], horizontal: boolean, limit: number) {
  if (!edges.length) return [];
  // Nur durchgehend freie Zwischenräume überbrücken. Bei gemischten Größen
  // kann hinter einer Lücke ein gedrehtes Etikett in die Schnittlinie ragen.
  edges.sort((a, b) => a[1] - b[1]);
  const gutters = new Map<number, number>();
  const first = edges[0][1];
  let last = first;
  for (const [, start, end] of edges) {
    if (start > last) gutters.set(last, start);
    last = Math.max(last, end);
  }
  edges.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const paths: string[] = [];
  for (let i = 0; i < edges.length;) {
    let [line, start, end] = edges[i++];
    while (
      i < edges.length &&
      edges[i][0] === line &&
      (edges[i][1] <= end || edges[i][1] === gutters.get(end))
    )
      end = Math.max(end, edges[i++][2]);
    // Nur im freien Außenrand als Anlegehilfe für das Lineal verlängern.
    if (start === first) start = mm(Math.max(0, start - 2));
    if (end === last) end = mm(Math.min(limit, end + 2));
    paths.push(
      horizontal ? `M${start} ${line}H${end}` : `M${line} ${start}V${end}`,
    );
  }
  return paths;
}

export function cutMarks(
  sheet: Sheet,
  layout: SheetLayout,
  index: number,
): Mark[] {
  const slots = layout.page(index);
  if (!layout.optimized) {
    const corners = cropMarks(sheet);
    return slots.map(({ x, y }) => ({ ...corners, x, y }));
  }

  const rows: Edge[] = [];
  const columns: Edge[] = [];
  for (const {
    x,
    y,
    width = sheet.width,
    height = sheet.height,
    rotated,
  } of slots) {
    const left = mm(x),
      top = mm(y);
    const right = mm(x + (rotated ? height : width));
    const bottom = mm(y + (rotated ? width : height));
    rows.push([top, left, right], [bottom, left, right]);
    columns.push([left, top, bottom], [right, top, bottom]);
  }
  const paths = guides(rows, true, layout.width).concat(
    guides(columns, false, layout.height),
  );
  // Wenige SVG-Elemente, aber keine überlangen Argumentlisten in pdf-lib.
  const marks: Mark[] = [];
  for (let i = 0; i < paths.length; i += 512)
    marks.push({
      kind: "path",
      x: 0,
      y: 0,
      scale: 1,
      color: "#aaaaaa",
      stroke: 0.1,
      d: paths.slice(i, i + 512).join(""),
    });
  return marks;
}
