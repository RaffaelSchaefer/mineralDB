import type { Fields } from "./api";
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
  stale: boolean;
};
export type Entry =
  | Review
  | { name: string; error: string }
  | { name: string; error?: undefined; design: Layout }
  | { name: string; error?: undefined; print: PrintJob };
export type ReviewView = {
  filter: "all" | "new" | "edit" | "labels" | "warning";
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
    ("id" in entry && (entry.stale || entry.duplicate !== null))
  );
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

export function reviewGroups(entries: Entry[], query: string) {
  const words = normalize(query.trim()).split(/\s+/).filter(Boolean);
  const groups: Record<ReviewView["filter"], Entry[]> = {
    all: [],
    new: [],
    edit: [],
    labels: [],
    warning: [],
  };
  for (const entry of entries) {
    if (words.length) {
      if (entry.error !== undefined) continue;
      // Auch bei einer Umbenennung unter beiden Namen auffindbar. Private Felder bleiben verdeckt.
      const values =
        "design" in entry
          ? [entry.design.design.name]
          : "print" in entry
            ? [
                entry.print.layout.design.name,
                ...entry.print.rows.flatMap(({ code, mineral }) => [
                  code,
                  mineral,
                ]),
              ]
            : [entry.before, entry.after].flatMap(
                ({ code, mineral, place }) => [code, mineral, place],
              );
      const text = normalize(values.join(" "));
      if (!words.every((word) => text.includes(word))) continue;
    }
    groups.all.push(entry);
    if ("id" in entry) groups[entry.id === null ? "new" : "edit"].push(entry);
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
