import type { Place } from "./api";
import { t } from "./i18n.ts";
import type { Candidate, Match } from "./locationMatch";

export type Result = { place: Place; match?: Match };
export type Group = { rows: Result[]; count: number };
export type Selection = Map<number, Candidate>;
export const categories = {
  mine: () => t("Abbaustellen", "Mining sites"),
  locality: () => t("Orte und Gelände", "Places and terrain"),
  review: () => t("Einzeln prüfen", "Review individually"),
  nearby: () => t("Nur Umgebung", "Vicinity only"),
  missing: () => t("Ohne Treffer", "No match"),
};

const englishTypes: Record<Candidate["type"], string> = {
  Abbaustelle: "Mining site",
  Siedlung: "Settlement",
  Ortslage: "Locality",
  Gletscher: "Glacier",
  "Berg oder Hügel": "Mountain or hill",
  Einzelobjekt: "Landmark",
  Gelände: "Terrain",
};

export function candidateType({ type }: Candidate) {
  return t(type, englishTypes[type]);
}

export function matchNote({ note, noteEn }: Match) {
  return t(note, noteEn);
}

export type Category = keyof typeof categories;
export type Filter = Category | "selected";

export function unlocated(places: Place[]) {
  return places.filter((p) => p.lat == null && p.lon == null);
}

export function tally(rows: Result[]) {
  const counts = { mine: 0, locality: 0, review: 0, nearby: 0, missing: 0 };
  for (const { match } of rows) counts[match?.kind ?? "missing"]++;
  return counts;
}

function normalize(text: string) {
  return text
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replaceAll("ß", "ss");
}

// Erst filtern, dann gruppieren. „Alle“ darf auch bei mehreren Schreibweisen
// derselben Grube keine ausgeblendeten Fundorte mit auswählen.
export function groupResults(
  rows: Result[],
  filter: Filter,
  query: string,
  selection: Selection,
) {
  const search = normalize(query.trim());
  const groups = new Map<string, Group>();
  for (const row of rows) {
    const { place, match } = row;
    if (
      filter === "selected"
        ? !selection.has(place.id)
        : (match?.kind ?? "missing") !== filter
    )
      continue;
    const point = match?.point;
    if (
      search &&
      ![place.name, place.country, point?.name, match?.alternative?.name].some(
        (text) => text && normalize(text).includes(search),
      )
    )
      continue;
    const key =
      match?.kind === "mine" && point
        ? [point.source, point.lat, point.lon].join("|")
        : String(place.id);
    let group = groups.get(key);
    if (!group) {
      group = { rows: [], count: 0 };
      groups.set(key, group);
    }
    group.rows.push(row);
    group.count += place.count;
  }
  return [...groups.values()].sort((a, b) => b.count - a.count);
}

export function checked(rows: Result[], selected: Selection) {
  const count = rows.filter(({ place }) => selected.has(place.id)).length;
  return count === 0 ? false : count === rows.length ? true : "mixed";
}

// Nur für Abbaustellen gibt es eine Mehrfachauswahl. Andere Vorschläge
// werden einzeln mit genau dem Punkt aus der Kartenvorschau bestätigt.
export function selectMines(selected: Selection, rows: Result[], add: boolean) {
  const next = new Map(selected);
  for (const { place, match } of rows) {
    if (match?.kind !== "mine") continue;
    if (add) next.set(place.id, match.point);
    else next.delete(place.id);
  }
  return next;
}

export function prepareSelection(rows: Result[], selected: Selection) {
  const locations = [];
  let specimens = 0,
    mines = 0;
  for (const { place, match } of rows) {
    const point = selected.get(place.id);
    if (
      !point ||
      !match ||
      match.kind === "nearby" ||
      place.lat != null ||
      place.lon != null ||
      (point !== match.point &&
        (match.kind !== "review" || point !== match.alternative))
    )
      continue;
    const { lat, lon, source } = point;
    locations.push({
      id: place.id,
      name: place.name,
      lat,
      lon,
      source,
      kind: match.kind,
    });
    specimens += place.count;
    if (match.kind === "mine") mines++;
  }
  return { locations, specimens, mines };
}
