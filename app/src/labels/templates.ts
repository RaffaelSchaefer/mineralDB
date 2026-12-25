import { createDesign, fields, fonts, presets, type Template } from "./design";
import { boxSizes, defaultSheet, layoutSheet } from "./sheet";

export type Draft = Template & { name?: string };
export type Saved = Template & { name: string };
const library = "labels.templates.v1";
const recent = "labels.draft.v1";

function valid(d: Draft) {
  const { design, sheet } = d;
  return (
    presets.includes(design.preset) &&
    !layoutSheet(sheet, 1).error &&
    (!design.logo || design.logo.startsWith("data:image/png;base64,")) &&
    Array.isArray(design.items) &&
    design.items.every(
      (i) =>
        Object.hasOwn(fields, i.field) &&
        Object.hasOwn(fonts, i.font) &&
        typeof i.text === "string" &&
        Number.isFinite(i.size) &&
        i.size > 0 &&
        (!i.box || [i.box.x, i.box.y, i.box.w, i.box.h].every(Number.isFinite)),
    )
  );
}

export function lastDraft(): Draft {
  try {
    const d: Draft = JSON.parse(localStorage.getItem(recent) ?? "null");
    if (d && valid(d)) return d;
  } catch {
    /* Eine defekte lokale Vorlage darf den Editor nicht blockieren. */
  }
  const [width, height] = boxSizes[1];
  return {
    design: createDesign("Sammlungsdose"),
    sheet: { ...defaultSheet, width, height },
    marks: true,
  };
}

export function savedTemplates(): Saved[] {
  try {
    const list: Saved[] = JSON.parse(localStorage.getItem(library) ?? "[]");
    return list.filter((d) => typeof d.name === "string" && valid(d));
  } catch {
    return [];
  }
}

// Verbrauchte Plätze und Stückzahlen gelten nur für diesen Druckauftrag.
export function reusable(d: Draft) {
  return { ...d, sheet: { ...d.sheet, start: 1, copies: 1 } };
}

export function remember(d: Draft) {
  localStorage.setItem(recent, JSON.stringify(reusable(d)));
}
export function storeTemplates(list: Saved[]) {
  localStorage.setItem(library, JSON.stringify(list));
}
