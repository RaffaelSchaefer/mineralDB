import {
  fit,
  layoutSheet,
  sheetIssue,
  type Sheet,
  type SheetLayout,
  type Slot,
} from "./sheet.ts";

export type Packing = "cut" | "paper" | "manual";
type Size = { width: number; height: number };
type Plan = SheetLayout | { error: string };
const same = (a: Size, b: Size) => a.width === b.width && a.height === b.height;
const valid = ({ width, height }: Size) =>
  Number.isFinite(width) && width > 0 && Number.isFinite(height) && height > 0;

function grid(sheet: Sheet, count: number, rotated: boolean): Plan {
  const { width, height, landscape } = sheet;
  const layout = layoutSheet(
    rotated ? { ...sheet, width: height, height: width } : sheet,
    count,
  );
  if (layout.error !== null) return layout;
  return {
    ...layout,
    optimized: true,
    landscape,
    mixed: false,
    page: (i) =>
      layout.page(i).map((slot) => ({ ...slot, width, height, rotated })),
  };
}

// Ein gerader Schnitt trennt zwei jeweils regelmäßige Raster. Alle möglichen
// Trennlinien durchprobieren, auch wenn dafür eine ganze Zeile weichen muss.
function strips(sheet: Sheet, count: number, base: SheetLayout): SheetLayout {
  const { width, height, left, top, copies, gapX, gapY } = sheet;
  const across = base.width - left - sheet.right;
  const down = base.height - top - sheet.bottom;
  let capacity = base.capacity;
  let split: { vertical: boolean; n: number; turned: number } | undefined;
  for (const vertical of [false, true]) {
    const limit = vertical ? base.columns : base.rows;
    const run = vertical ? base.rows : base.columns;
    const turned = vertical
      ? fit(down, width, gapY)
      : fit(across, height, gapX);
    if (!turned) continue;
    for (let n = 1; n <= limit; n++) {
      // Vor dem gedrehten Streifen liegt genau ein weiterer Zwischenraum.
      // Die Abstände bleiben an den Blattachsen, auch bei gedrehten Etiketten.
      const bands = vertical
        ? fit(across - n * (width + gapX), height, gapX)
        : fit(down - n * (height + gapY), width, gapY);
      const slots = n * run + turned * bands;
      if (slots > capacity && slots <= 10_000) {
        capacity = slots;
        split = { vertical, n, turned };
      }
    }
  }
  const total = count * copies;
  const pages = Math.ceil(total / capacity);
  if (!split || pages >= base.pages) return base;
  const { vertical, n, turned } = split;
  const columns = vertical ? n : base.columns;
  const rows = vertical ? base.rows : n;
  const first = columns * rows;
  const rotatedColumns = vertical ? (capacity - first) / turned : turned;
  const positions = Array.from({ length: capacity }, (_, i) => {
    const rotated = i >= first;
    const col = rotated ? rotatedColumns : columns;
    const j = rotated ? i - first : i;
    const x =
      (rotated && vertical ? columns * (width + gapX) : 0) +
      (j % col) * ((rotated ? height : width) + gapX);
    const y =
      (rotated && !vertical ? rows * (height + gapY) : 0) +
      Math.floor(j / col) * ((rotated ? width : height) + gapY);
    return { x: left + x, y: top + y, width, height, rotated };
  });
  // Die Leserichtung bleibt auch bei einem senkrechten Reststreifen erhalten.
  if (vertical) positions.sort((a, b) => a.y - b.y || a.x - b.x);
  return {
    ...base,
    capacity,
    pages,
    mixed: true,
    page(index) {
      if (!Number.isInteger(index) || index < 0 || index >= pages) return [];
      const start = index * capacity;
      return positions
        .slice(0, total - start)
        .map((pos, j) => ({ ...pos, index: Math.floor((start + j) / copies) }));
    },
  };
}

// Unterschiedliche Maße in Listenreihenfolge in bündigen Reihen stellen.
// Nur die Seitengrenzen merken, auch bei vielen Tausend Stufen.
function shelves(
  sheet: Sheet,
  sizes: Size[],
  base: SheetLayout,
  turn: boolean,
) {
  const room = base.width - sheet.left - sheet.right;
  const depth = base.height - sheet.top - sheet.bottom;
  const total = sizes.length * sheet.copies;
  const starts: number[] = [];
  let capacity = 0;
  let used = 0;
  function fill(start: number, slots?: Slot[]) {
    let x = 0,
      y = 0,
      line = 0;
    let bottom = 0;
    let i = start;
    while (i < total) {
      const index = Math.floor(i / sheet.copies);
      const { width, height } = sizes[index];
      const upright = x + width <= room + 1e-9 && y + height <= depth + 1e-9;
      const sideways =
        (turn || width > room + 1e-9 || height > depth + 1e-9) &&
        x + height <= room + 1e-9 &&
        y + width <= depth + 1e-9;
      if (!upright && !sideways) {
        if (!x) break;
        y = bottom + sheet.gapY;
        x = line = 0;
        continue;
      }
      const rotated =
        !upright ||
        (sideways && Math.abs(line - width) < Math.abs(line - height));
      slots?.push({
        index,
        width,
        height,
        rotated,
        x: sheet.left + x,
        y: sheet.top + y,
      });
      x += (rotated ? height : width) + sheet.gapX;
      line = Math.max(line, rotated ? width : height);
      bottom = y + line;
      i++;
    }
    if (!slots) used += bottom * room;
    return i;
  }
  for (let i = 0; i < total;) {
    starts.push(i);
    const end = fill(i);
    if (end === i || end - i > 10_000) return;
    capacity = Math.max(capacity, end - i);
    i = end;
  }
  const layout: SheetLayout = {
    ...base,
    mixed: true,
    pages: starts.length,
    capacity,
    page(index) {
      const result: Slot[] = [];
      if (Number.isInteger(index) && index >= 0 && index < starts.length)
        fill(starts[index], result);
      return result;
    },
  };
  return { layout, used };
}

// Eine Stufe kann durch Kopien auf mehreren Seiten liegen. Beim Umblättern
// die gewählte Seite behalten, sonst zur ersten passenden Seite springen.
export function locate(layout: SheetLayout, active: number, page: number) {
  const slots = page < layout.pages ? layout.page(page) : [];
  if (slots.length && slots[0].index <= active && slots.at(-1)!.index >= active)
    return page;
  let left = 0,
    right = layout.pages - 1;
  while (left < right) {
    const mid = Math.floor((left + right) / 2);
    if (layout.page(mid).at(-1)!.index < active) left = mid + 1;
    else right = mid;
  }
  return left;
}

export function planSheet(
  sheet: Sheet,
  count: number,
  mode: Packing,
  overrides?: ReadonlyMap<number, Size>,
): Plan {
  if (
    !Number.isSafeInteger(count) ||
    count < 0 ||
    !Number.isSafeInteger(sheet.copies) ||
    sheet.copies < 1
  )
    return sheetIssue(
      "Gib eine gültige Anzahl und ganze Kopien ab 1 an.",
      "Enter a valid quantity and a whole number of copies, at least 1.",
    );
  if (count * sheet.copies > 150_000)
    return sheetIssue(
      "Bitte höchstens 150.000 Etiketten auf einmal drucken.",
      "Print up to 150,000 labels at a time.",
    );
  if (!valid(sheet))
    return sheetIssue(
      "Die Etikettenmaße müssen größer als 0 sein.",
      "Label dimensions must be greater than 0.",
    );
  const first = overrides?.get(0) ?? sheet;
  let different = false;
  let mixed = !same(first, sheet) && overrides?.size !== count;
  if (overrides) {
    for (const [index, size] of overrides) {
      if (!Number.isInteger(index) || index < 0 || index >= count)
        return sheetIssue(
          "Die Auswahl hat sich geändert. Setze die Einzelgrößen zurück.",
          "The selection has changed. Reset individual sizes.",
        );
      if (!valid(size))
        return sheetIssue(
          "Die Etikettenmaße müssen größer als 0 sein.",
          "Label dimensions must be greater than 0.",
        );
      if (!same(size, sheet)) different = true;
      if (!same(size, first)) mixed = true;
    }
  }
  if (mode === "manual") {
    if (different)
      return sheetIssue(
        "Die Einzelgrößen passen nicht zum vorgestanzten Bogen. Verwende das Rastermaß oder wähle eine automatische Anordnung.",
        "Individual sizes do not match the pre-cut sheet. Use the slot size or choose an automatic layout.",
      );
    return layoutSheet(sheet, count);
  }
  const sizes = mixed
    ? Array.from({ length: count }, (_, i) => overrides?.get(i) ?? sheet)
    : undefined;
  let best: SheetLayout | undefined;
  let bestRotated = false;
  let used = Infinity;
  let issue = sheetIssue(
    "Die Etiketten passen nicht auf das Blatt. Prüfe Größen und Ränder.",
    "The labels do not fit on the sheet. Check the sizes and margins.",
  );
  for (const landscape of [sheet.landscape, !sheet.landscape]) {
    const s = {
      ...sheet,
      width: first.width,
      height: first.height,
      start: 1,
      landscape,
    };
    for (const rotated of [false, true]) {
      const base = grid(s, count, rotated);
      if (base.error !== null) {
        issue = base;
        continue;
      }
      if (sizes) {
        for (const turn of mode === "paper" ? [false, true] : [false]) {
          const candidate = shelves(s, sizes, base, turn);
          if (!candidate) continue;
          if (
            !best ||
            candidate.layout.pages < best.pages ||
            (candidate.layout.pages === best.pages && candidate.used < used)
          ) {
            best = candidate.layout;
            used = candidate.used;
          }
        }
        break;
      }
      const candidate =
        mode === "paper" && !rotated ? strips(s, count, base) : base;
      if (
        !best ||
        candidate.pages < best.pages ||
        (candidate.pages === best.pages &&
          ((best.mixed && !candidate.mixed) ||
            (best.mixed === candidate.mixed &&
              (candidate.capacity > best.capacity ||
                (candidate.capacity === best.capacity &&
                  bestRotated &&
                  !rotated)))))
      ) {
        best = candidate;
        bestRotated = rotated;
      }
    }
  }
  return best ?? issue;
}
