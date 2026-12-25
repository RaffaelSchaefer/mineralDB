import { planSheet, type Packing } from "./packing.ts";
import { boxSizes, defaultSheet, paperFormats, type Sheet } from "./sheet.ts";

export const orderSheet: Sheet = {
  ...defaultSheet,
  width: boxSizes[1][0],
  height: boxSizes[1][1],
  gapX: 3,
  gapY: 3,
};

export type Size = Pick<Sheet, "width" | "height">;
export type QueueEntry = { id: number; size: Size | null };
export type Job = { ids: number[]; byId: ReadonlyMap<number, Size> };
export function queued(entries: QueueEntry[]): Job {
  const byId = new Map<number, Size>();
  const ids = entries.map(({ id, size }) => {
    if (size) byId.set(id, size);
    return id;
  });
  return { ids, byId };
}

export type PrintSettings = {
  sheet: Sheet;
  marks: boolean;
  mode: Packing;
  ruler: boolean;
};

export type Order = PrintSettings & {
  design: string;
  activeId: number;
};

export function restoreSizes(ids: number[], job?: Pick<Job, "byId">) {
  const sizes = new Map<number, Size>();
  if (job?.byId.size)
    ids.forEach((id, index) => {
      const size = job.byId.get(id);
      if (size) sizes.set(index, size);
    });
  return sizes;
}

export const standardPrint: PrintSettings = {
  sheet: orderSheet,
  marks: true,
  mode: "cut",
  ruler: false,
};

export function validSize(size: Size) {
  return (
    !!size &&
    [size.width, size.height].every(
      (n) => Number.isFinite(n) && n > 0 && n <= 5080,
    )
  );
}

export function validSheet(sheet: Sheet) {
  return (
    validSize(sheet) &&
    typeof sheet.format === "string" &&
    (sheet.format === "custom" || Object.hasOwn(paperFormats, sheet.format)) &&
    typeof sheet.landscape === "boolean" &&
    [sheet.customWidth, sheet.customHeight].every(
      (n) => Number.isFinite(n) && n > 0 && n <= 5080,
    ) &&
    [
      sheet.left,
      sheet.right,
      sheet.top,
      sheet.bottom,
      sheet.gapX,
      sheet.gapY,
    ].every((n) => Number.isFinite(n) && n >= 0) &&
    [sheet.start, sheet.copies].every((n) => Number.isSafeInteger(n) && n >= 1)
  );
}

export function validSettings(value: PrintSettings) {
  return (
    !!value &&
    validSheet(value.sheet) &&
    ["cut", "paper", "manual"].includes(value.mode) &&
    typeof value.marks === "boolean" &&
    typeof value.ruler === "boolean" &&
    planSheet(value.sheet, 1, value.mode).error === null
  );
}

export type Profile = PrintSettings & { name: string };
export type Preferences = {
  last: PrintSettings;
  profiles: Profile[];
  sizes: Size[];
};
const storage = "labels.print.v1";
export function printPreferences(): Preferences {
  const fallback = { last: standardPrint, profiles: [], sizes: [] };
  try {
    const data: Preferences = JSON.parse(
      localStorage.getItem(storage) ?? "null",
    );
    if (!data) return fallback;
    return {
      last: validSettings(data.last) ? data.last : standardPrint,
      profiles: Array.isArray(data.profiles)
        ? data.profiles.filter(
            (p) =>
              validSettings(p) && typeof p.name === "string" && p.name.trim(),
          )
        : [],
      sizes: Array.isArray(data.sizes) ? data.sizes.filter(validSize) : [],
    };
  } catch {
    return fallback;
  }
}

// Der erste freie Platz gehört ausschließlich zum gerade eingelegten Bogen.
// Keine IDs, Designtexte oder Stufendaten in den Geräteeinstellungen ablegen.
export function forNextSheet({
  sheet,
  mode,
  marks,
  ruler,
}: PrintSettings): PrintSettings {
  return { sheet: { ...sheet, start: 1 }, mode, marks, ruler };
}
export function savePreferences(prefs: Preferences) {
  localStorage.setItem(
    storage,
    JSON.stringify({ ...prefs, last: forNextSheet(prefs.last) }),
  );
}

export function formats(custom: Size[]) {
  return [...boxSizes.map(([width, height]) => ({ width, height })), ...custom];
}

export function sameSize(a: Size, b: Size) {
  return a.width === b.width && a.height === b.height;
}

export function parseMm(value: string) {
  const text = value.trim().replace(",", ".");
  const n = /^(?:\d+\.?\d*|\.\d+)$/.test(text) ? Number(text) : NaN;
  return n > 0 && n <= 5080 ? n : undefined;
}
