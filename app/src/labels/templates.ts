import { t } from "../i18n.ts";
import { validCustomText } from "./customText.ts";
import {
  createDesign,
  fields,
  fonts,
  maxDesignItems,
  presets,
  presetName,
  isPresetName,
  qrLinkIssue,
  type Template,
} from "./design.ts";
import { imageLimits } from "./logo.ts";
import { orderSheet, validSheet } from "./order.ts";

export type Draft = Template & { name?: string };
export type Saved = Template & { name: string };

export type Library = {
  version: 1;
  templates: Saved[];
  favorite: string;
  unreadable: unknown[];
};

const color = (value: string) =>
  typeof value === "string" && /^#[a-f0-9]{6}$/iu.test(value);
const validOpacity = (alpha: number) =>
  Number.isFinite(alpha) && alpha >= 0 && alpha <= 1;
function validImage(value: string, limit: number) {
  if (
    typeof value !== "string" ||
    value.length > limit ||
    !/^data:image\/png;base64,iVBORw0KGgo[A-Za-z0-9+/]+=*$/u.test(value)
  )
    return false;
  try {
    // Nur den PNG-Kopf lesen. Große Bildbibliotheken nicht bei jedem Öffnen dekodieren.
    const bytes = Uint8Array.from(atob(value.slice(22, 54)), (c) =>
      c.charCodeAt(0),
    );
    const data = new DataView(bytes.buffer);
    return (
      data.getUint32(8) === 13 &&
      data.getUint32(12) === 0x49484452 &&
      [data.getUint32(16), data.getUint32(20)].every((n) => n > 0 && n <= 1200)
    );
  } catch {
    return false;
  }
}
function valid(value: unknown): value is Draft {
  if (!value || typeof value !== "object") return false;
  const { design, sheet, marks, name } = value as Draft;
  const seen = new Set<string>();
  return (
    !!design &&
    validSheet(sheet) &&
    typeof marks === "boolean" &&
    (name === undefined ||
      (typeof name === "string" && !!name.trim() && name.length <= 70)) &&
    presets.includes(design.preset) &&
    ["none", "single", "double"].includes(design.frame) &&
    color(design.ink) &&
    color(design.paper) &&
    (design.logo === undefined || validImage(design.logo, imageLimits.logo)) &&
    (design.logoOpacity === undefined || validOpacity(design.logoOpacity)) &&
    (design.background === undefined ||
      (!!design.background &&
        validImage(design.background.image, imageLimits.background) &&
        validOpacity(design.background.opacity) &&
        ["cover", "contain"].includes(design.background.fit))) &&
    (design.qrLink === undefined ||
      (typeof design.qrLink === "string" && !qrLinkIssue(design.qrLink))) &&
    Array.isArray(design.items) &&
    design.items.length > 0 &&
    design.items.length <= maxDesignItems &&
    design.items.every((i) => {
      if (
        !i ||
        typeof i.field !== "string" ||
        (i.field !== "text" && seen.has(i.field))
      )
        return false;
      seen.add(i.field);
      const b = i.box;
      // Das dynamische Bild gehört nie ins Design, auch nicht beim Reimport.
      if (
        i.field === "photo" &&
        (i.text !== "" ||
          (i.fit !== undefined && i.fit !== "contain" && i.fit !== "cover") ||
          Object.keys(i).some(
            (key) =>
              ![
                "field",
                "text",
                "font",
                "visible",
                "bold",
                "align",
                "size",
                "color",
                "box",
                "fit",
              ].includes(key),
          ) ||
          (b &&
            Object.keys(b).some((key) => !["x", "y", "w", "h"].includes(key))))
      )
        return false;
      return (
        Object.hasOwn(fields, i.field) &&
        typeof i.font === "string" &&
        Object.hasOwn(fonts, i.font) &&
        typeof i.text === "string" &&
        i.text.length <= 500 &&
        (i.custom === undefined ||
          (i.field === "text" &&
            i.text === "" &&
            validCustomText(i.custom, maxDesignItems))) &&
        typeof i.visible === "boolean" &&
        typeof i.bold === "boolean" &&
        (i.withCompanions === undefined ||
          typeof i.withCompanions === "boolean") &&
        ["left", "center", "right"].includes(i.align) &&
        color(i.color) &&
        Number.isFinite(i.size) &&
        i.size > 0 &&
        (b === undefined ||
          (!!b &&
            [b.x, b.y, b.w, b.h].every(Number.isFinite) &&
            b.x >= 0 &&
            b.y >= 0 &&
            b.w > 0 &&
            b.h > 0 &&
            b.x + b.w <= 100.000001 &&
            b.y + b.h <= 100.000001))
      );
    }) &&
    // Ein Upgrade ergänzt alle fehlenden Standardfelder.
    design.items.filter((item) => item.field === "text").length +
      Object.keys(fields).length -
      1 <=
      maxDesignItems
  );
}

// Neue Felder in älteren Designs anbieten, ohne das Druckbild zu ändern.
function upgrade(draft: Saved): Saved {
  const items = draft.design.items;
  const added = createDesign(draft.design.preset)
    .items.filter(({ field }) => !items.some((i) => i.field === field))
    .map((item) => ({ ...item, visible: false }));
  if (!added.length) return draft;
  return { ...draft, design: { ...draft.design, items: [...items, ...added] } };
}

// Erst die Bibliothek in der SQLite-Sicherung gehört sicher zur Sammlung.
// Bei Dateien und alten Geräteentwürfen sind selbst identische IDs fremd.
function detachFields(draft: Saved): Saved {
  const items = draft.design.items.map((item) =>
    item.custom
      ? {
          ...item,
          custom: { ...item.custom, ids: item.custom.ids.map(() => null) },
        }
      : item,
  );
  return { ...draft, design: { ...draft.design, items } };
}

export function readLibrary(value: unknown): Library {
  const data = value as Library | null;
  if (data === null)
    return {
      version: 1,
      templates: [],
      favorite: "Sammlungsdose",
      unreadable: [],
    };
  if (
    !data ||
    data.version !== 1 ||
    !Array.isArray(data.templates) ||
    typeof data.favorite !== "string" ||
    (data.unreadable !== undefined && !Array.isArray(data.unreadable))
  )
    throw new Error(
      t(
        "Die Designbibliothek ist nicht lesbar.",
        "The design library is unreadable.",
      ),
    );
  const templates: Saved[] = [];
  const unreadable: unknown[] = [...(data.unreadable ?? [])];
  const names = new Set<string>();
  for (const draft of data.templates) {
    if (
      !valid(draft) ||
      !draft.name ||
      names.has(draft.name.trim().toLowerCase())
    ) {
      unreadable.push(draft);
      continue;
    }
    names.add(draft.name.trim().toLowerCase());
    templates.push(upgrade(draft));
  }
  return { version: 1, templates, favorite: data.favorite, unreadable };
}

export function legacyLibrary([list, draft, favorite]: (string | null)[]):
  | Library
  | undefined {
  if (!list && !draft && !favorite) return;
  const unreadable: unknown[] = [];
  function parse(raw: string) {
    try {
      return JSON.parse(raw) as unknown;
    } catch {
      return raw;
    }
  }
  const parsed = list ? parse(list) : [];
  if (!Array.isArray(parsed)) unreadable.push(parsed);
  const data = readLibrary({
    version: 1,
    templates: Array.isArray(parsed) ? parsed : [],
    favorite: favorite || "Sammlungsdose",
    unreadable,
  });
  if (draft) {
    const last = parse(draft);
    if (valid(last)) {
      const original =
        data.templates.find((d) => d.name === last.name)?.design ??
        createDesign(last.design.preset, "Mineraliensammlung");
      const entry = upgrade({
        ...last,
        name: unusedName(t("Letzter Entwurf", "Last draft"), data.templates),
      });
      if (JSON.stringify(entry.design) !== JSON.stringify(original))
        data.templates.unshift(entry);
    } else if (last !== null) data.unreadable.push(last);
  }
  data.templates = data.templates.map(detachFields);
  return data;
}

export function importDesign(value: unknown, list: Saved[]) {
  const file = value as { version?: number; template?: unknown } | null;
  if (file?.version !== 1 || !valid(file.template) || !file.template.name)
    throw new Error(
      t(
        "Diese Datei enthält kein gültiges Etikettendesign.",
        "This file does not contain a valid label design.",
      ),
    );
  const entry = file.template;
  return detachFields(
    upgrade({
      ...entry,
      name: unusedName(file.template.name.trim(), list),
    }),
  );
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
