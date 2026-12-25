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

// An beiden Enden der 50-mm-Strecke liegen Querstriche. Zwei Millimeter
// gehören bereits den Schnittmarken. Kleine Ränder bleiben ganz frei.
export function rulerMarks(
  sheet: Sheet,
  layout: Pick<SheetLayout, "width" | "height">,
): Mark[] {
  const { width, height } = layout;
  const horizontal = width >= 60 && (sheet.top >= 9 || sheet.bottom >= 9);
  const vertical = height >= 60 && (sheet.left >= 9 || sheet.right >= 9);
  if (!horizontal && !vertical) return [];
  const annotated = horizontal && width >= 76;
  const x = horizontal
    ? (width - (annotated ? 60 : 50)) / 2
    : sheet.left >= 9
      ? sheet.left - 4
      : width - sheet.right + 4;
  const y = horizontal
    ? sheet.top >= 9
      ? sheet.top - 4
      : height - sheet.bottom + 4
    : (height - 50) / 2;
  let d = horizontal ? "M0 0H50" : "M0 0V50";
  for (let i = 0; i <= 50; i += 5) {
    const n = i === 0 || i === 50 ? 1.5 : i % 10 === 0 ? 1 : 0.5;
    d += horizontal
      ? "M" + i + " " + -n + "V" + n
      : "M" + -n + " " + i + "H" + n;
  }
  const color = "#434343";
  const result: Mark[] = [
    { kind: "path", x, y, d, scale: 1, stroke: 0.15, color },
  ];
  if (annotated)
    result.push({
      kind: "text",
      text: "50 mm",
      x: x + 52,
      y: y + 0.7,
      face: "Sans",
      size: 2,
      color,
    });
  return result;
}
