import type { CustomField, Fields } from "./api";
import { formatCoordinates } from "./coordinates.ts";
import { fieldKinds } from "./customFieldTemplates.ts";
import { formatCustomValue } from "./customFields.ts";
import { t } from "./i18n.ts";
import type { Layout } from "./labels/proposedDesign";
import type { PrintJob } from "./labels/PrintProposal";

export type Review = {
  name: string;
  error?: undefined;
  id: number | null;
  /** Aktueller Stand der Stufe, bei einer neuen Stufe leer. */
  before: Fields;
  after: Fields;
  duplicate: string | null;
  custom?: {
    field: Pick<CustomField, "id" | "name" | "kind" | "unit">;
    before: string;
    after: string;
  }[];
  stale: boolean;
};
type Locality = {
  id: number;
  name: string;
  country: string;
  specimens: number;
  coordinates: { lat: number; lon: number } | null;
  position_source: {
    url: string;
    kind: "mine" | "locality" | "review";
    undoable: boolean;
  } | null;
  mineralienatlas_url: string | null;
};
export type LocalityReview = {
  before: Locality;
  after: Locality;
  stale: boolean;
};
export type Entry =
  | Review
  | { name: string; error: string }
  | { name: string; error?: undefined; locality: LocalityReview }
  | { name: string; error?: undefined; design: Layout }
  | { name: string; error?: undefined; print: PrintJob };
export type ReviewView = {
  filter: "all" | "new" | "edit" | "localities" | "labels" | "warning";
  query: string;
  name?: string;
};

export const publicFields = [
  "code",
  "mineral",
  "place",
  "companions",
  "form",
] as const;
export const privateFields = [
  "kind",
  "source",
  "year",
  "price",
  "cents",
] as const;

export function needsReview(entry: Entry) {
  return (
    entry.error !== undefined ||
    ("locality" in entry && entry.locality.stale) ||
    ("id" in entry && (entry.stale || entry.duplicate !== null))
  );
}

export function acceptLabel(entry: Entry) {
  if (entry.error !== undefined || "print" in entry) return;
  if ("locality" in entry)
    return entry.locality.stale
      ? undefined
      : t("Für Fundort übernehmen", "Apply to locality");
  if ("design" in entry) return t("Design speichern", "Save design");
  if (entry.stale && entry.custom?.length) return;
  return needsReview(entry)
    ? t("Trotzdem übernehmen", "Accept anyway")
    : t("Übernehmen", "Accept");
}

export function customDifferences(custom: Review["custom"] = []) {
  return custom.map(({ field, before, after }) => {
    const [de, en] = fieldKinds[field.kind];
    return {
      label: field.name + " · " + t(de, en),
      old: formatCustomValue(field, before),
      next: formatCustomValue(field, after),
    };
  });
}

export function localityDifferences({ before, after }: LocalityReview) {
  const pair = (point: Locality["coordinates"]) =>
    point ? formatCoordinates(point.lat, point.lon) : "";
  const source = (match: Locality["position_source"]) =>
    match?.kind === "locality"
      ? t("Ungefähre Lage", "Approximate position") + "\n" + match.url
      : (match?.url ?? "");
  return [
    {
      label: t("Koordinaten", "Coordinates"),
      old: pair(before.coordinates),
      next: pair(after.coordinates),
    },
    {
      label: t("Ortsquelle", "Position source"),
      old: source(before.position_source),
      next: source(after.position_source),
    },
    {
      label: t("Atlas-Link", "Atlas link"),
      old: before.mineralienatlas_url ?? "",
      next: after.mineralienatlas_url ?? "",
    },
  ].filter(({ old, next }) => old !== next);
}

// Gemeinsame Wortfolge bestimmen, damit kleine Korrekturen in langen
// Fundorten und Beschreibungen auffallen. Den Originaltext nie neu zusammensetzen.
export function wordChanges(before: string, after: string) {
  const words = /[\p{L}\p{M}\p{N}]+(?:[-‐‑][\p{L}\p{M}\p{N}]+)*/gu;
  const a = [...before.matchAll(words)];
  const b = [...after.matchAll(words)];
  // Sehr lange Importtexte nur spaltenweise vergleichen.
  if (a.length < 2 || b.length < 2 || a.length * b.length > 250_000) return;
  const lengths = Array.from(
    { length: a.length + 1 },
    () => new Uint16Array(b.length + 1),
  );
  for (let i = a.length - 1; i >= 0; i--)
    for (let j = b.length - 1; j >= 0; j--)
      lengths[i][j] =
        a[i][0] === b[j][0]
          ? lengths[i + 1][j + 1] + 1
          : Math.max(lengths[i + 1][j], lengths[i][j + 1]);
  if (lengths[0][0] < 2) return;
  const removed: RegExpExecArray[] = [];
  const added: RegExpExecArray[] = [];
  let i = 0,
    j = 0;
  while (i < a.length || j < b.length) {
    if (i < a.length && j < b.length && a[i][0] === b[j][0]) {
      i++;
      j++;
    } else if (
      j === b.length ||
      (i < a.length && lengths[i + 1][j] >= lengths[i][j + 1])
    ) {
      removed.push(a[i++]);
    } else {
      added.push(b[j++]);
    }
  }
  return { removed, added };
}

function normalize(text: string) {
  return text
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replaceAll("ß", "ss");
}

function searchValues(entry: Entry) {
  if (entry.error !== undefined) return [];
  if ("locality" in entry) {
    const { id, name, country } = entry.locality.before;
    return [String(id), name, country];
  }
  if ("design" in entry) return [entry.design.design.name];
  if ("print" in entry)
    return [
      entry.print.layout.design.name,
      ...entry.print.rows.flatMap(({ code, mineral }) => [code, mineral]),
    ];
  // Auch bei einer Umbenennung unter beiden Namen auffindbar. Private Felder bleiben verdeckt.
  return [entry.before, entry.after].flatMap(({ code, mineral, place }) => [
    code,
    mineral,
    place,
  ]);
}

export function reviewGroups(entries: Entry[], query: string) {
  const words = normalize(query.trim()).split(/\s+/).filter(Boolean);
  const groups: Record<ReviewView["filter"], Entry[]> = {
    all: [],
    new: [],
    edit: [],
    localities: [],
    labels: [],
    warning: [],
  };
  for (const entry of entries) {
    if (words.length) {
      const text = normalize(searchValues(entry).join(" "));
      if (!words.every((word) => text.includes(word))) continue;
    }
    groups.all.push(entry);
    if ("id" in entry) groups[entry.id === null ? "new" : "edit"].push(entry);
    else if ("locality" in entry) groups.localities.push(entry);
    else if (entry.error === undefined) groups.labels.push(entry);
    if (needsReview(entry)) groups.warning.push(entry);
  }
  return groups;
}

// Das Backend sortiert die Dateinamen aufsteigend. Nach einer Übernahme
// rückt die nächste Stufe nach, am Listenende die vorherige.
export function reviewPosition(entries: Entry[], name?: string) {
  if (name === undefined) return 0;
  const position = entries.findIndex((entry) => entry.name >= name);
  return position < 0 ? entries.length - 1 : position;
}

// Nur die beim Öffnen des Dialogs sichtbaren Vorschläge zählen, auch wenn
// während der Bestätigung weitere Dateien im Eingang erscheinen.
export function batch(entries: Entry[], action: "accept" | "discard") {
  const targets =
    action === "accept"
      ? entries.filter((entry) => "id" in entry && !needsReview(entry))
      : entries;
  return {
    action,
    names: targets.map(({ name }) => name),
    skipped: entries.length - targets.length,
  };
}
