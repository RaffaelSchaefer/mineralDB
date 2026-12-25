import {
  createDesign,
  fields,
  fonts,
  presets,
  type Template,
} from "./design.ts";
import { orderSheet } from "./order.ts";

export type Draft = Template & { name?: string };
export type Saved = Template & { name: string };
const library = "labels.templates.v1";
const recent = "labels.draft.v1";

function valid(d: Draft) {
  const { design, sheet } = d;
  return (
    !!design &&
    !!sheet &&
    presets.includes(design.preset) &&
    [sheet.width, sheet.height].every(
      (n) => Number.isFinite(n) && n > 0 && n <= 5080,
    ) &&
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

export function savedTemplates(): Saved[] {
  let list: Saved[] = [];
  try {
    const entries: Saved[] = JSON.parse(localStorage.getItem(library) ?? "[]");
    list = entries.filter((d) => d?.name?.trim() && valid(d));
    // Übernehme den letzten ungespeicherten Entwurf aus dem alten Dialog.
    const draft: Draft = JSON.parse(localStorage.getItem(recent) ?? "null");
    if (draft && valid(draft)) {
      const original =
        list.find((t) => t.name === draft.name)?.design ??
        createDesign(draft.design.preset);
      if (JSON.stringify(draft.design) !== JSON.stringify(original))
        list.unshift({ ...draft, name: unusedName("Letzter Entwurf", list) });
    }
  } catch {
    // Gespeicherte Designs bleiben auch bei einem beschädigten Entwurf erhalten.
  }
  return list;
}

export function storeTemplates(list: Saved[]) {
  localStorage.setItem(library, JSON.stringify(list));
  localStorage.removeItem(recent);
}

export function builtin(preset: Draft["design"]["preset"]): Draft {
  return {
    design: createDesign(preset),
    sheet: { ...orderSheet },
    marks: true,
  };
}

export const designKey = (draft: Draft) =>
  draft.name ? "saved:" + draft.name : draft.design.preset;
const standard = "labels.default.v1";
export function defaultKey() {
  try {
    return localStorage.getItem(standard) || "Sammlungsdose";
  } catch {
    return "Sammlungsdose";
  }
}
export function setDefaultKey(value: string) {
  localStorage.setItem(standard, value);
}

export function nameError(name: string, templates: Saved[], original?: string) {
  const key = name.trim().toLocaleLowerCase("de");
  if (!key) return "Gib einen Namen ein.";
  if (
    presets.some((p) => p.toLocaleLowerCase("de") === key) ||
    templates.some(
      (t) => t.name !== original && t.name.toLocaleLowerCase("de") === key,
    )
  )
    return "Dieser Name ist bereits vergeben.";
  return "";
}

export function unusedName(name: string, templates: Saved[]) {
  let candidate = name.slice(0, 70);
  for (let n = 2; nameError(candidate, templates); n++) {
    const suffix = " " + n;
    candidate = name.slice(0, 70 - suffix.length) + suffix;
  }
  return candidate;
}
