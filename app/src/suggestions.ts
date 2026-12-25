import { locale } from "./i18n.ts";
import type { Fields } from "./api";

export type SuggestionField = "mineral" | "place" | "companions" | "source";
export type Suggestion = [name: string, matches: number, count: number];

export function contextFor(
  field: SuggestionField,
  f: Fields,
  defaults?: Fields,
) {
  // A-Codes wie „AV-Fluorit-2-1-3“ haben oft ein gemeinsames Präfix.
  const codePrefix = f.code.trim().match(/^(.+-)\d+-\d+-\d+$/)?.[1] ?? "";
  return {
    codePrefix,
    mineral: f.mineral.trim(),
    place: f.place.trim(),
    companions: f.companions.trim(),
    form: f.form.trim(),
    source: f.source.trim(),
    kind: f.kind === defaults?.kind ? "" : f.kind,
    year: f.year === defaults?.year ? "" : f.year,
    [field]: "",
  };
}

export function rankSuggestions(
  rows: Suggestion[],
  known?: ReadonlyMap<string, number>,
) {
  const alphabet = new Intl.Collator(locale(), { numeric: true });
  const candidates = [...rows];
  if (known) {
    const matches = new Set(rows.map(([name]) => name));
    for (const name of known.keys()) {
      if (!matches.has(name)) candidates.push([name, 0, 0]);
    }
  }
  return candidates.sort(
    (a, b) => b[1] - a[1] || b[2] - a[2] || alphabet.compare(a[0], b[0]),
  );
}

// Bei der Paragenese nur das letzte Mineral ersetzen. Trennzeichen bleiben erhalten.
export function currentEntry(field: SuggestionField, value: string) {
  const end =
    field === "companions"
      ? Math.max(value.lastIndexOf(","), value.lastIndexOf(";")) + 1
      : 0;
  const prefix = value.slice(0, end);
  const rest = value.slice(end);
  const entered = new Set(
    prefix.split(/[,;]/).map((part) => part.trim().toLowerCase()),
  );
  return {
    text: rest.trim(),
    entered,
    replace(name: string) {
      return prefix + (prefix ? rest.match(/^\s*/)?.[0] || " " : "") + name;
    },
  };
}
