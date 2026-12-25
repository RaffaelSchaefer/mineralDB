import { t, locale } from "../i18n.ts";
export const paperFormats = {
  A3: [297, 420],
  A4: [210, 297],
  A5: [148, 210],
  A6: [105, 148],
} as const;

export const boxSizes = [
  [25, 25],
  [40, 30],
  [55, 37],
] as const;

// Alle Maße in mm. Die Startposition zählt ab 1 und gilt nur für Blatt 1.
export type Sheet = {
  format: keyof typeof paperFormats | "custom";
  landscape: boolean;
  customWidth: number;
  customHeight: number;
  left: number;
  right: number;
  top: number;
  bottom: number;
  width: number;
  height: number;
  gapX: number;
  gapY: number;
  start: number;
  copies: number;
};

export const defaultSheet: Sheet = {
  format: "A4",
  landscape: false,
  customWidth: 210,
  customHeight: 297,
  left: 10,
  right: 10,
  top: 10,
  bottom: 10,
  width: 60,
  height: 30,
  gapX: 5,
  gapY: 5,
  start: 1,
  copies: 1,
};

// x/y bezeichnen die linke obere Ecke auf dem Blatt, width/height die
// Etikettenmaße vor einer optionalen Drehung um 90° im Uhrzeigersinn.
export type Slot = {
  x: number;
  y: number;
  index: number;
  width?: number;
  height?: number;
  rotated?: boolean;
};
export type SheetLayout = {
  error: null;
  width: number;
  height: number;
  columns: number;
  rows: number;
  capacity: number;
  pages: number;
  landscape?: boolean;
  mixed?: boolean;
  optimized?: boolean;
  page: (index: number) => Slot[];
};

export function paperSize(sheet: Sheet) {
  const [width, height] =
    sheet.format === "custom"
      ? [sheet.customWidth, sheet.customHeight]
      : paperFormats[sheet.format];
  return sheet.landscape ? { width: height, height: width } : { width, height };
}

// Hinter dem letzten Etikett entfällt der Abstand. Die Toleranz fängt
// Rundungsfehler bei exakt passenden Dezimalmaßen ab.
export function fit(space: number, size: number, gap: number) {
  const rest = space - size + 1e-9;
  return rest < 0 ? 0 : 1 + Math.floor(rest / (size + gap));
}

// Die Vorschau behält berechnete Pläne beim Sprachwechsel im Speicher.
export function sheetIssue(de: string, en: string) {
  return {
    get error(): string {
      return t(de, en);
    },
  };
}

export function layoutSheet(
  sheet: Sheet,
  count: number,
): SheetLayout | { error: string } {
  if (sheet.format !== "custom" && !Object.hasOwn(paperFormats, sheet.format))
    return sheetIssue("Wähle ein Papierformat.", "Choose a paper size.");
  const { width, height } = paperSize(sheet);
  if (![width, height].every((n) => Number.isFinite(n) && n > 0 && n <= 5080))
    return sheetIssue(
      "Die Blattmaße müssen größer als 0 und höchstens 5.080 mm sein.",
      "Sheet dimensions must be greater than 0 and at most 5,080 mm.",
    );
  if (![sheet.width, sheet.height].every((n) => Number.isFinite(n) && n > 0))
    return sheetIssue(
      "Die Etikettenmaße müssen größer als 0 sein.",
      "Label dimensions must be greater than 0.",
    );
  const { left, right, top, bottom, gapX, gapY, start, copies } = sheet;
  if (
    ![left, right, top, bottom, gapX, gapY].every(
      (n) => Number.isFinite(n) && n >= 0,
    )
  )
    return sheetIssue(
      "Ränder und Abstände müssen mindestens 0 mm betragen.",
      "Margins and spacing must be at least 0 mm.",
    );
  const columns = fit(width - left - right, sheet.width, gapX);
  const rows = fit(height - top - bottom, sheet.height, gapY);
  if (!columns || !rows)
    return sheetIssue(
      "Kein Etikett passt auf das Blatt. Verkleinere die Etiketten oder die Ränder.",
      "No labels fit on the sheet. Reduce the label size or margins.",
    );
  const capacity = columns * rows;
  if (capacity > 10_000)
    return sheetIssue(
      "Vergrößere die Etiketten auf höchstens 10.000 Plätze pro Blatt.",
      "Increase the label size so no more than 10,000 labels fit on a sheet.",
    );
  if (!Number.isInteger(start) || start < 1 || start > capacity)
    return {
      get error() {
        const limit = capacity.toLocaleString(locale());
        return t(
          `Wähle eine Startposition zwischen 1 und ${limit}.`,
          `Choose a starting position between 1 and ${limit}.`,
        );
      },
    };
  if (!Number.isSafeInteger(copies) || copies < 1)
    return sheetIssue(
      "Gib eine ganze Zahl ab 1 für die Kopien an.",
      "Enter a whole number of copies, at least 1.",
    );

  const skip = start - 1;
  const total = skip + count * copies;
  if (!Number.isSafeInteger(count) || count < 0 || !Number.isSafeInteger(total))
    return sheetIssue(
      "Die Anzahl der Etiketten ist ungültig.",
      "The number of labels is invalid.",
    );
  const pages = count ? Math.ceil(total / capacity) : 0;
  const stepX = sheet.width + gapX;
  const stepY = sheet.height + gapY;
  return {
    error: null,
    width,
    height,
    columns,
    rows,
    capacity,
    pages,
    page(index) {
      if (!Number.isInteger(index) || index < 0 || index >= pages) return [];
      const base = index * capacity;
      const slots: Slot[] = [];
      const end = Math.min(capacity, total - base);
      for (let i = index === 0 ? skip : 0; i < end; i++) {
        slots.push({
          x: left + (i % columns) * stepX,
          y: top + Math.floor(i / columns) * stepY,
          index: Math.floor((base + i - skip) / copies),
        });
      }
      return slots;
    },
  };
}
