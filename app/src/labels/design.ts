import { t } from "../i18n.ts";
import { encode } from "uqr";
import type { CustomField, LabelRow } from "../api";
import { customText, type CustomText, type LabelValues } from "./customText.ts";
import type { Sheet } from "./sheet";

export const fields = {
  mineral: () => "Mineral",
  code: () => t("Nummer", "Number"),
  place: () => t("Fundort", "Locality"),
  country: () => t("Land", "Country"),
  formula: () => t("Formel", "Formula"),
  system: () => t("Kristallsystem", "Crystal system"),
  strunz: () => "Strunz 9",
  lapis: () => "Lapis",
  companions: () => t("Paragenese", "Associated minerals"),
  form: () => t("Ausprägung", "Habit"),
  year: () => t("Erwerbsjahr", "Acquisition year"),
  provenance: () => t("Vorbesitz", "Previous owner"),
  caption: () => t("Sammlungsname", "Collection name"),
  logo: () => "Logo",
  photo: () => t("Stufenfoto", "Specimen photo"),
  qr: () => t("QR-Code", "QR code"),
  rule: () => t("Trennlinie", "Divider"),
  text: () => t("Freitext", "Custom text"),
};
export type Field = keyof typeof fields;
export type Specimen = Omit<LabelRow, "id"> & {
  custom?: LabelValues;
  // Nur im lokalen Druckauftrag. Ohne sichtbares Foto undefined, bei Lesefehler null.
  photo?: string | null;
  formula: string;
  system: string;
  lapis: string;
  strunz: string;
  lapisGroup?: boolean;
};

// Nur ausdrücklich freigegebene Felder. Platzhalter behalten in jeder
// Oberflächensprache ihre Bedeutung und werden genau einmal ausgewertet.
export const placeholders = {
  code: ["Nummer", "Number"],
  mineral: ["Mineral", "Mineral"],
  companions: ["Paragenese", "Associated minerals"],
  form: ["Ausprägung", "Habit"],
  place: ["Fundort", "Locality"],
  country: ["Land", "Country"],
  formula: ["Formel", "Formula"],
  system: ["Kristallsystem", "Crystal system"],
  lapis: ["Lapis", "Lapis"],
  strunz: ["Strunz", "Strunz"],
  provenance: ["Vorbesitz", "Previous owner"],
} as const;
const variables = new Map<string, keyof typeof placeholders>();
for (const key of Object.keys(placeholders) as (keyof typeof placeholders)[]) {
  for (const name of placeholders[key]) variables.set(name.toLowerCase(), key);
}

export function expandText(text: string, row: Specimen) {
  return text.replace(/\{([^{}]+)\}/gu, (token, name: string) => {
    const key = variables.get(name.trim().toLowerCase());
    return key ? (row[key] ?? "") : token;
  });
}

export type Box = { x: number; y: number; w: number; h: number };
export const fonts = {
  Sans: "DejaVu Sans",
  Condensed: "DejaVu Sans Condensed",
  Serif: "DejaVu Serif",
  Mono: "DejaVu Mono",
  Tinos: "Tinos",
};
export type Font = keyof typeof fonts;
export type Item = {
  field: Field;
  visible: boolean;
  text: string;
  font: Font;
  bold: boolean;
  align: "left" | "center" | "right";
  // Nennschriftgröße in Punkt bezogen auf ein Etikett von 60 × 30 mm.
  size: number;
  color: string;
  // Frei gesetzte Positionen und Größen in Prozent des Etiketts.
  box?: Box;
  fit?: "contain" | "cover";
  withCompanions?: boolean;
  custom?: CustomText;
};
export const presets = [
  "Sammlungsdose",
  "Kabinett",
  "Systematik",
  "Inventar",
  "Leere Fläche",
] as const;
const presetNames: Record<(typeof presets)[number], string> = {
  Sammlungsdose: "Specimen box",
  Kabinett: "Cabinet",
  Systematik: "Classification",
  Inventar: "Inventory",
  "Leere Fläche": "Blank canvas",
};

// Die deutschen Schlüssel bleiben auch in gespeicherten Designs erhalten.
export function presetName(preset: Design["preset"]) {
  return t(preset, presetNames[preset]);
}
// Reserve both translations so changing language cannot create duplicate menu entries.
export function isPresetName(key: string) {
  return presets.some(
    (p) => p.toLowerCase() === key || presetNames[p].toLowerCase() === key,
  );
}
// Auch bisher voll belegte Designs erhalten das zusätzliche Standardfeld.
export const maxDesignItems = 501;
export type Design = {
  preset: (typeof presets)[number];
  items: Item[];
  frame: "none" | "single" | "double";
  ink: string;
  paper: string;
  logo?: string;
  logoOpacity?: number;
  background?: { image: string; opacity: number; fit: "cover" | "contain" };
  qrLink?: string;
};
export type Template = {
  design: Design;
  sheet: Sheet;
  marks: boolean;
  ruler?: boolean;
};
export const isText = (f: Field) =>
  !["logo", "photo", "rule", "qr"].includes(f);
export const usesPhoto = (design: Design) =>
  design.items.some((item) => item.visible && item.field === "photo");
export const scale = (s: Sheet, design: Design) =>
  design.preset === "Sammlungsdose"
    ? Math.min(1, s.width / 28, s.height / 28)
    : Math.min(s.width / 60, s.height / 30);
export const pt = 72 / 25.4;

export const defaultCaption = () =>
  t("Mineraliensammlung", "Mineral collection");

export function createDesign(
  preset: Design["preset"],
  captionText: string = defaultCaption(),
): Design {
  const classic = preset === "Kabinett";
  const blue = preset === "Systematik";
  const blank = preset === "Leere Fläche";
  const ink = classic ? "#19534c" : blue ? "#224f86" : "#1d2328";
  const enabled = ["mineral", "place", "country", "code"];
  if (classic) enabled.push("caption", "logo", "rule");
  else if (blue)
    enabled.push("formula", "system", "strunz", "lapis", "qr", "rule");
  else if (!blank) enabled.push("form", "companions");
  const items = (Object.keys(fields) as Field[])
    .filter((f) => f !== "text")
    .map((field): Item => {
      const title = field === "mineral";
      const code = field === "code";
      const caption = field === "caption";
      return {
        field,
        visible: !blank && enabled.includes(field),
        text: caption ? captionText : "",
        font: code ? "Mono" : classic && (title || caption) ? "Serif" : "Sans",
        bold: title || code,
        align:
          code && classic
            ? "right"
            : (classic || blank) && !caption
              ? "center"
              : "left",
        size: title
          ? 16
          : caption
            ? 8
            : code && !classic
              ? 11
              : field === "place"
                ? 9
                : 8,
        color: ["place", "form", "companions", "formula", "year"].includes(
          field,
        )
          ? "#262b31"
          : ink,
      };
    });
  if (preset === "Sammlungsdose") {
    const sizes: Partial<Record<Field, number>> = {
      mineral: 10,
      provenance: 6.5,
      place: 10,
      code: 8,
      caption: 6,
    };
    for (const item of items) {
      item.font = "Tinos";
      item.align = "center";
      item.color = "#111111";
      item.visible = Object.hasOwn(sizes, item.field);
      item.size = sizes[item.field] ?? 8;
      if (item.field === "mineral") item.withCompanions = true;
    }
    return { preset, items, frame: "double", ink: "#111111", paper: "#ffffff" };
  }
  return {
    preset,
    items,
    frame: classic ? "double" : blue || blank ? "none" : "single",
    ink,
    paper: "#ffffff",
  };
}

export function textItem(): Item {
  return {
    field: "text",
    text: t("Eigener Text", "Custom text"),
    font: "Sans",
    bold: false,
    size: 9,
    align: "center",
    color: "#1d2328",
    visible: true,
  };
}

export function customItem(field: CustomField): Item {
  return {
    ...textItem(),
    text: "",
    custom: {
      ids: [field.id],
      separator: field.kind === "number" ? " × " : " · ",
      showName: false,
      showUnit: true,
    },
  };
}

// Felder ohne feste Position teilen den verfügbaren Raum. Auch bei fehlenden
// Werten bleiben gleiche Felder auf einem Druckbogen an derselben Stelle.
export function arrange(design: Design, sheet: Sheet): Box[] {
  const boxes = design.items.map(() => ({ x: 5, y: 40, w: 90, h: 20 }));
  const active = (f: Field) =>
    design.items.findIndex((i) => i.visible && i.field === f);
  const logo = active("logo"),
    code = active("code"),
    caption = active("caption");
  const qr = active("qr"),
    rule = active("rule");
  const ratio = sheet.height / sheet.width;
  const photo = active("photo");
  // Auch ohne Foto bleiben die Textspalten für alle Stufen gleich breit.
  function reservePhoto(
    x: number,
    y: number,
    width: number,
    h: number,
    hasText: boolean,
  ) {
    if (photo < 0) return width;
    const w = hasText ? Math.min(width * 0.42, h * ratio) : width;
    boxes[photo] = { x: x + width - w, y, w, h };
    return hasText ? width - w - 2 : 0;
  }
  if (design.preset === "Sammlungsdose") {
    // Feste Fußzeilen wie auf den Dosen. Der Mittelteil darf bei schmalen
    // Etiketten vollständig für einen mehrzeiligen Fundort genutzt werden.
    const inset = ratio < 0.8 ? 5 : 6;
    let top = 6,
      bottom = 95;
    function put(i: number, y: number, h: number) {
      if (i >= 0) boxes[i] = { x: inset, y, w: 100 - inset * 2, h };
    }
    if (caption >= 0) {
      bottom -= 7;
      put(caption, bottom, 7);
    }
    if (code >= 0) {
      bottom -= 10;
      put(code, bottom, 10);
    }
    const title = active("mineral"),
      prev = active("provenance");
    if (title >= 0) {
      const h = ratio < 0.72 ? 14 : 21;
      put(title, top, h);
      top += h;
    }
    if (logo >= 0) {
      boxes[logo] = { x: inset, y: 6, w: 12, h: 13 };
      if (title >= 0) {
        boxes[title].x += 13;
        boxes[title].w -= 26;
      } else top += 14;
    }
    if (prev >= 0) {
      put(prev, top, 9);
      top += 9;
    }
    if (rule >= 0) {
      put(rule, top, 3);
      top += 3;
    }
    let right = inset;
    if (qr >= 0) {
      const w = Math.min(35, (bottom - top) * ratio);
      boxes[qr] = { x: 100 - inset - w, y: top, w, h: bottom - top };
      right += w + 2;
    }
    const body = design.items
      .map((item, i) =>
        item.visible &&
        ![
          "caption",
          "code",
          "mineral",
          "provenance",
          "logo",
          "photo",
          "qr",
          "rule",
        ].includes(item.field)
          ? i
          : -1,
      )
      .filter((i) => i >= 0);
    const width = reservePhoto(
      inset,
      top,
      100 - inset - right,
      bottom - top,
      body.length > 0,
    );
    const weight = (i: number) => (design.items[i].field === "place" ? 4 : 1);
    const unit =
      (bottom - top) / (body.reduce((sum, i) => sum + weight(i), 0) || 1);
    for (const i of body) {
      const h = weight(i) * unit;
      boxes[i] = { x: inset, y: top, w: width, h };
      top += h;
    }
    return boxes.map((box, i) => design.items[i].box ?? box);
  }
  let left = 5,
    top = 6;
  if (logo >= 0) {
    const w = Math.min(20, 17 * ratio);
    boxes[logo] = { x: left, y: top, w, h: 17 };
    left += w + 2;
  }
  if (caption >= 0)
    boxes[caption] = {
      x: left,
      y: top,
      w: (code >= 0 ? 67 : 95) - left,
      h: 17,
    };
  if (code >= 0) {
    const x = caption >= 0 ? 69 : left;
    boxes[code] = { x, y: top, w: 95 - x, h: 17 };
  }
  if (logo >= 0 || caption >= 0 || code >= 0) top += 18;
  if (rule >= 0) {
    boxes[rule] = { x: 5, y: top, w: 90, h: 4 };
    top += 6;
  }
  let width = 90;
  if (qr >= 0) {
    const w = Math.min(37, (94 - top) * ratio);
    boxes[qr] = { x: 95 - w, y: top, w, h: 94 - top };
    width -= w + 2;
  }
  const weights: number[] = design.items.map(({ field, visible }) => {
    if (
      !visible ||
      ["code", "caption", "logo", "photo", "qr", "rule"].includes(field)
    )
      return 0;
    return field === "mineral" ? 2 : field === "place" ? 1.4 : 1;
  });
  const totalWeight = weights.reduce((sum, n) => sum + n, 0);
  width = reservePhoto(5, top, width, 94 - top, totalWeight > 0);
  let unit = (94 - top) / (totalWeight || 1);
  // Bei freier Gestaltung bleiben die ersten Textfelder gut verschiebbar.
  if (design.preset === "Leere Fläche") {
    unit = Math.min(15, unit);
    top += (94 - top - totalWeight * unit) / 2;
  }
  // Die Formel steht unmittelbar unter dem Mineral.
  const order: Field[] = [
    "mineral",
    "provenance",
    "formula",
    "system",
    "strunz",
    "lapis",
    "form",
    "companions",
    "place",
    "country",
    "year",
    "text",
  ];
  for (const field of order) {
    design.items.forEach((item, index) => {
      if (item.field !== field || !weights[index]) return;
      const h = weights[index] * unit;
      boxes[index] = { x: 5, y: top, w: width, h };
      top += h;
    });
  }
  return boxes.map((box, i) => design.items[i].box ?? box);
}

export function boundBox(box: Box): Box {
  const w = Math.max(2, Math.min(100, box.w)),
    h = Math.max(2, Math.min(100, box.h));
  return {
    x: Math.max(0, Math.min(100 - w, box.x)),
    y: Math.max(0, Math.min(100 - h, box.y)),
    w,
    h,
  };
}

export function physical(box: Box, s: Sheet): Box {
  return {
    x: (box.x * s.width) / 100,
    y: (box.y * s.height) / 100,
    w: (box.w * s.width) / 100,
    h: (box.h * s.height) / 100,
  };
}

export type Face = `${Font}${"" | "Bold"}`;
export const faceOf = (item: Item): Face =>
  `${item.font}${item.bold ? "Bold" : ""}`;
export type Measure = (face: Face, text: string) => number;
export type Mark =
  | {
      kind: "text";
      text: string;
      face: Face;
      x: number;
      y: number;
      size: number;
      color: string;
    }
  | {
      kind: "path";
      d: string;
      x: number;
      y: number;
      scale: number;
      color: string;
      stroke?: number;
      qr?: boolean;
    }
  | { kind: "logo"; box: Box }
  | { kind: "photo"; box: Box; source: string; fit: "contain" | "cover" };

// Alle Zeichenpositionen in mm. Vorschau und PDF verwenden dieselben Messwerte.
function fitText(
  text: string,
  item: Item,
  box: Box,
  maxSize: number,
  measure: Measure,
  isBox: boolean,
): Mark[] {
  const face = faceOf(item);
  // Das vierzackige Trennzeichen der Fußzeile steht nicht in jeder Schrift.
  const width = (line: string) =>
    line.includes("✦")
      ? line.split("✦").reduce((n, part) => n + measure(face, part) + 0.9, -0.9)
      : measure(face, line);
  const singleWidth = width(text);
  let lines = [text];
  let size = Math.min(maxSize, box.h / 1.2, box.w / singleWidth);
  // Bei langen Fundorten zuerst einen Umbruch an Wortgrenzen probieren.
  if (
    size < maxSize &&
    text.includes(" ") &&
    !(isBox && ["code", "caption", "provenance"].includes(item.field))
  ) {
    // Ein Bindestrich nach einem importierten Leerzeichen bleibt am Wort.
    const words = text.split(/ (?!-)/u);
    const space = width(" ");
    const lengths = words.map(width);
    for (let n = 2; n <= Math.min(4, words.length); n++) {
      const target = Math.min(maxSize, box.h / (1.2 * n));
      if (target <= size) break;
      const trial: string[] = [];
      let current = "",
        used = 0,
        widest = 0;
      for (let j = 0; j < words.length; j++) {
        if (
          current &&
          (used + space + lengths[j]) * target > box.w &&
          trial.length < n - 1
        ) {
          trial.push(current);
          widest = Math.max(widest, used);
          current = "";
          used = 0;
        }
        used += lengths[j] + (current ? space : 0);
        current += (current ? " " : "") + words[j];
      }
      trial.push(current);
      const next = Math.min(target, box.w / Math.max(used, widest));
      if (next > size) {
        lines = trial;
        size = next;
      }
    }
  }
  if (
    isBox &&
    item.field === "mineral" &&
    item.withCompanions &&
    box.w / box.h < 6.1 &&
    singleWidth * maxSize > box.w
  ) {
    const words = text.split(" ");
    if (words.length >= 3) {
      const pair = [words.slice(0, 2).join(" "), words.slice(2).join(" ")];
      const doubleSize = Math.min(
        maxSize,
        box.h / 2.4,
        box.w / Math.max(...pair.map(width)),
      );
      if (doubleSize > size * 0.72) {
        size = doubleSize;
        lines = pair;
      }
    }
  }
  const result: Mark[] = [];
  lines.forEach((line, i) => {
    const spare = box.w - width(line) * size;
    let x =
      box.x +
      (item.align === "left" ? 0 : item.align === "center" ? spare / 2 : spare);
    const centered = box.h / 2 + (0.345 - (lines.length - 1) * 0.6) * size;
    const first =
      isBox && item.field === "place"
        ? Math.min(centered, box.h * 0.05 + size * 0.95)
        : centered;
    const y = box.y + first + i * 1.2 * size;
    line.split("✦").forEach((part, partIndex) => {
      if (partIndex) {
        result.push({
          kind: "path",
          x,
          y: y - size * 0.8,
          scale: (size * 0.9) / 10,
          color: item.color,
          d: "M5 0L6 4L10 5L6 6L5 10L4 6L0 5L4 4Z",
        });
        x += size * 0.9;
      }
      if (part)
        result.push({
          kind: "text",
          text: part,
          face,
          color: item.color,
          size,
          x,
          y,
        });
      x += width(part) * size;
    });
  });
  return result;
}

function crystal(box: Box, color: string): Mark {
  const size = Math.min(box.w, box.h);
  return {
    kind: "path",
    x: box.x + (box.w - size) / 2,
    y: box.y + (box.h - size) / 2,
    scale: size / 24,
    d: "M12 1L18 6V12L22 9V17L16 22H8L2 17V9L6 12V6ZM6 6L12 10L18 6M12 10V22M6 12L9 15V22M18 12L15 15V22",
    color,
    stroke: 1.35,
  };
}

export const maxQrBytes = 512;
const encoder = new TextEncoder();
export function qrIssue(code: string) {
  if (!code.trim())
    return t(
      "QR-Code fehlt, weil die Stufe keine Nummer hat.",
      "No QR code because the specimen has no number.",
    );
  if (encoder.encode(code).length > maxQrBytes)
    return t(
      "Die Nummer ist zu lang. Der QR-Code entfällt.",
      "The number is too long. The QR code will be omitted.",
    );
}

const qrNumber = /\{\s*(?:Nummer|Number)\s*\}/giu;
const linkTooLong = () =>
  t(
    "Der Link ist zu lang für den QR-Code. Kürze die Adresse.",
    "The link is too long for the QR code. Shorten the URL.",
  );

// Nur Pfad, Suchparameter und Fragment dürfen sich je Stufe ändern.
export function qrLinkIssue(link: string) {
  const template = link.trim();
  if (!template)
    return t("Gib einen Link für den QR-Code ein.", "Enter a QR code link.");
  if (template.length > maxQrBytes) return linkTooLong();
  const sample = template.replace(qrNumber, "1");
  if (/[{}]/u.test(sample))
    return t(
      "Im Link ist nur der Platzhalter {Nummer} möglich.",
      "Only the {Number} placeholder is supported in a link.",
    );
  const invalid = t(
    "Gib eine gültige Adresse mit https:// oder http:// ein.",
    "Enter a valid address starting with https:// or http://.",
  );
  if (
    !/^https?:\/\/[^/?#@{}]+(?:[/?#]|$)/iu.test(template) ||
    /[\s\\\p{Cc}\p{Cs}]/u.test(sample)
  )
    return invalid;
  try {
    new URL(sample);
  } catch {
    return invalid;
  }
  if (encoder.encode(sample).length > maxQrBytes) return linkTooLong();
}

export function qrContent(
  code: string,
  link?: string,
): { value: string; issue?: string } {
  if (link === undefined) {
    const issue = qrIssue(code);
    return issue ? { value: "", issue } : { value: code };
  }
  const issue = qrLinkIssue(link);
  if (issue) return { value: "", issue };
  if (!link.includes("{")) return { value: link.trim() };
  if (!code.trim())
    return {
      value: "",
      issue: t(
        "QR-Code fehlt. Der Link benötigt eine Stufennummer.",
        "No QR code. The link needs a specimen number.",
      ),
    };
  if (code.length > maxQrBytes) return { value: "", issue: linkTooLong() };
  const value = link.trim().replace(qrNumber, encodeURIComponent(code));
  if (encoder.encode(value).length > maxQrBytes)
    return { value: "", issue: linkTooLong() };
  return { value };
}

// Bei einem festen Link teilen alle Etiketten den QR-Pfad, auch bei
// unterschiedlichen Größen. Pro Design bleibt nur das letzte Muster erhalten.
const patterns = new WeakMap<
  Design,
  { value: string; size: number; d: string }
>();
function qrPattern(design: Design, value: string) {
  const cached = patterns.get(design);
  if (cached?.value === value) return cached;
  const { size, data } = encode(value, { border: 4, ecc: "M" });
  let d = "";
  data.forEach((row, j) => {
    for (let i = 0; i < size; i++) {
      if (!row[i]) continue;
      const start = i;
      while (row[i + 1]) i++;
      const length = i - start + 1;
      d += `M${start} ${j}h${length}v1h-${length}Z`;
    }
  });
  const pattern = { value, size, d };
  patterns.set(design, pattern);
  return pattern;
}

function qrCode(design: Design, box: Box, value: string): Mark[] {
  const { size, d } = qrPattern(design, value);
  const side = Math.min(box.w, box.h);
  const x = box.x + (box.w - side) / 2,
    y = box.y + (box.h - side) / 2;
  const scaleFactor = side / size;
  return [
    {
      kind: "path",
      x,
      y,
      scale: scaleFactor,
      d: `M0 0H${size}V${size}H0Z`,
      color: "#ffffff",
    },
    { kind: "path", x, y, scale: scaleFactor, d, color: "#000000", qr: true },
  ];
}

// Feldliste und Ausdruck verwenden denselben aufgelösten Wert.
export function fieldText(item: Item, design: Design, row: Specimen) {
  const { field } = item;
  if (field === "logo" || field === "photo" || field === "rule") return "";
  if (field === "qr") return qrContent(row.code, design.qrLink).value;
  let value: string;
  if (field === "text")
    value = item.custom
      ? customText(item.custom, row.custom)
      : expandText(item.text, row);
  else if (field === "caption") value = item.text;
  else if (field === "provenance")
    value = item.text.trim() || row.provenance || "";
  else if (field === "strunz") value = row.strunz ? "Strunz " + row.strunz : "";
  else if (field === "lapis")
    value = row.lapis
      ? (row.lapisGroup ? t("Lapis-Gruppe ", "Lapis group ") : "Lapis ") +
        row.lapis
      : "";
  else if (
    field === "mineral" &&
    item.withCompanions &&
    !design.items.some((i) => i.visible && i.field === "companions")
  )
    value = [row.mineral, row.companions.replace(/,\s*/gu, " ")].join(" ");
  else value = row[field] ?? "";
  value = value.trim().replace(/\s+/gu, " ").normalize();
  if (
    field === "place" &&
    design.items.some((i) => i.visible && i.field === "country")
  ) {
    const comma = value.lastIndexOf(",");
    if (
      comma > 0 &&
      row.country &&
      value
        .slice(comma + 1)
        .trim()
        .toLowerCase() === row.country.trim().toLowerCase()
    )
      value = value.slice(0, comma).trimEnd();
  }
  return value;
}

export function drawLabel(
  { design, sheet }: Template,
  boxes: Box[],
  row: Specimen,
  measure: Measure,
) {
  const marks: Mark[] = [];
  const { width: w, height: h } = sheet;
  const factor = scale(sheet, design);
  const isBox = design.preset === "Sammlungsdose";
  const frame = (inset: number, stroke: number) => {
    const a = inset * factor;
    marks.push({
      kind: "path",
      x: 0,
      y: 0,
      scale: 1,
      d: `M${a} ${a}H${w - a}V${h - a}H${a}Z`,
      color: design.ink,
      stroke: stroke * factor,
    });
  };
  if (design.frame !== "none") frame(isBox ? 0.65 : 0.8, isBox ? 0.38 : 0.28);
  if (design.frame === "double") frame(isBox ? 1.2 : 1.35, 0.1);
  let decorationCount = marks.length;
  let qrProblem: string | undefined;
  let photoProblem: string | undefined;
  design.items.forEach((item, index) => {
    if (!item.visible) return;
    const box = physical(boxes[index], sheet);
    const { field, color } = item;
    if (field === "logo") {
      if (design.logo && design.logoOpacity === 0) return;
      marks.push(design.logo ? { kind: "logo", box } : crystal(box, color));
    } else if (field === "photo") {
      if (row.photo)
        marks.push({
          kind: "photo",
          box,
          source: row.photo,
          fit: item.fit ?? "contain",
        });
      else if (row.photo === null)
        photoProblem = t(
          "Das Stufenfoto kann nicht geladen werden. Das Bildfeld bleibt leer.",
          "The specimen photo could not be loaded. The photo field will be blank.",
        );
    } else if (field === "rule") {
      decorationCount++;
      marks.push({
        kind: "path",
        x: box.x,
        y: box.y + box.h / 2,
        scale: 1,
        d: `M0 0H${box.w}`,
        color,
        stroke: Math.min(0.18 * factor, box.h),
      });
    } else if (field === "qr") {
      const { value, issue } = qrContent(row.code, design.qrLink);
      qrProblem = issue;
      if (value) marks.push(...qrCode(design, box, value));
    } else {
      const value = fieldText(item, design, row);
      if (value)
        marks.push(
          ...fitText(
            value,
            item,
            box,
            (item.size * factor) / pt,
            measure,
            isBox,
          ),
        );
    }
  });
  const graphicOnly =
    (design.background?.opacity ?? 0) > 0 &&
    !design.items.some((item) => item.visible);
  const empty = marks.length === decorationCount && !graphicOnly;
  return {
    marks,
    empty,
    ...(qrProblem && { qrProblem }),
    ...(photoProblem && { photoProblem }),
  };
}

// Schnittmarken reichen nie in das Nachbaretikett. Bei bündigen Etiketten
// kennzeichnen kurze Striche auf den gemeinsamen Kanten die Schnitte.
export function cropMarks(sheet: Sheet): Mark {
  const { width: w, height: h, gapX, gapY } = sheet;
  const dx = gapX ? Math.min(2, gapX / 2) : -Math.min(1.5, w / 4);
  const dy = gapY ? Math.min(2, gapY / 2) : -Math.min(1.5, h / 4);
  return {
    kind: "path",
    x: 0,
    y: 0,
    scale: 1,
    color: "#5c5c5c",
    stroke: 0.1,
    d: `M${-dx} 0H0V${-dy}M${w + dx} 0H${w}V${-dy}M${-dx} ${h}H0V${h + dy}M${w + dx} ${h}H${w}V${h + dy}`,
  };
}
