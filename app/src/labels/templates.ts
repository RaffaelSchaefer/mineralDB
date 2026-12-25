import { t } from "../i18n.ts";
import {
  createDesign,
  fields,
  fonts,
  presets,
  presetName,
  isPresetName,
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
        list.find((entry) => entry.name === draft.name)?.design ??
        // Der frühere Dialog verwendete immer die deutsche Standardfußzeile.
        createDesign(draft.design.preset, "Mineraliensammlung");
      if (JSON.stringify(draft.design) !== JSON.stringify(original))
        list.unshift({
          ...draft,
          name: unusedName(t("Letzter Entwurf", "Last draft"), list),
        });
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

export function builtin(
  preset: Draft["design"]["preset"],
  caption?: string,
): Draft {
  return {
    design: createDesign(preset, caption),
    sheet: { ...orderSheet },
    marks: true,
  };
}

export const designName = (draft: Draft) =>
  draft.name ?? presetName(draft.design.preset);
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
  const key = name.trim().toLowerCase();
  if (!key) return t("Gib einen Namen ein.", "Enter a name.");
  if (
    (key !== original?.toLowerCase() && isPresetName(key)) ||
    templates.some(
      (entry) => entry.name !== original && entry.name.toLowerCase() === key,
    )
  )
    return t(
      "Dieser Name ist bereits vergeben.",
      "This name is already in use.",
    );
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
