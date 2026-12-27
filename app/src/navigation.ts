import type { CustomField, Features, Filter, Page } from "./api";
import { customValueError } from "./customFields.ts";
import { customKey, isCustom } from "./search.ts";
import type { SettingsView } from "./settingsSearch";
import type { ReviewView } from "./proposalReview";

export type LabelJob = { ids: number[]; selected: boolean };

export function listOrder(ids: number[], selection?: ReadonlySet<number>) {
  return selection?.size ? ids.filter((id) => selection.has(id)) : ids;
}

export function labelJob(
  ids: number[],
  total: number,
  selection?: ReadonlySet<number>,
): LabelJob {
  // Auch eine Suche kann auf die gesamte Sammlung zutreffen.
  if (!selection?.size && ids.length >= total)
    return { ids: [], selected: false };
  return { ids: listOrder(ids, selection), selected: !!selection?.size };
}

export function pageEnabled(page: Page, features: Features) {
  switch (page) {
    case "Fotos":
      return features.galleryEnabled;
    case "Fundstellenkarte":
      return features.mapEnabled;
    case "Etiketten":
      return features.labelsEnabled;
    default:
      return true;
  }
}

export type Route = {
  settings?: SettingsView;
  review?: ReviewView;
  selection?: ReadonlySet<number>;
  print?: boolean;
  page: Page;
  filter: Filter;
  focus: number | null;
  id?: number;
  scroll: number;
  anchor?: number;
  countryQuery?: string;
};

export type History = { past: Route[]; current: Route; future: Route[] };

// Nach einer Bearbeitung kann eine markierte Stufe aus dem Filter fallen.
// Liste und zugehörige Detailseiten teilen sich dieselbe Auswahl.
export function syncSelection(history: History, ids?: number[]): History {
  const { selection, filter } = history.current;
  if (!ids || !selection?.size) return history;
  const remaining = listOrder(ids, selection);
  if (remaining.length === selection.size) return history;
  const next = remaining.length ? new Set(remaining) : undefined;
  const sync = (route: Route) =>
    route.selection === selection && route.filter === filter
      ? { ...route, selection: next }
      : route;
  return {
    past: history.past.map(sync),
    current: sync(history.current),
    future: history.future.map(sync),
  };
}

// Auch beim Zurückblättern keine unsichtbaren Filter oder Sortierungen behalten.
export function syncCustomFields(
  history: History,
  fields: CustomField[],
): History {
  const known = new Map(fields.map((f) => [customKey(f), f]));
  const replacements = new Map<Filter, Filter>();
  function sync(route: Route) {
    const { filter } = route;
    const resetSort = isCustom(filter.sort) && !known.get(filter.sort)?.visible;
    const rules = filter.rules.filter((rule) => {
      if (!isCustom(rule.field)) return true;
      const field = known.get(rule.field);
      if (!field) return false;
      // Auch gleich aussehende Werte wie „12“ ändern beim Typwechsel ihre Bedeutung.
      if (rule.customKind) return rule.customKind === field.kind;
      return !customValueError(field, rule.value);
    });
    if (!resetSort && rules.length === filter.rules.length) return route;
    if (!replacements.has(filter))
      replacements.set(filter, {
        ...filter,
        rules,
        ...(resetSort && { sort: "code", desc: false }),
      });
    return {
      ...route,
      filter: replacements.get(filter)!,
      scroll: 0,
      anchor: undefined,
    };
  }
  const current = sync(history.current);
  const past = history.past.map(sync);
  const future = history.future.map(sync);
  return replacements.size ? { current, past, future } : history;
}

// Beim Umschalten in den Einstellungen auch Rückwärts- und Vorwärtsziele aktualisieren.
export function filterHistory(history: History, features: Features): History {
  function keep(entry: Route) {
    return pageEnabled(entry.page, features);
  }
  return {
    ...history,
    past: history.past.filter(keep),
    future: history.future.filter(keep),
  };
}

export function start(current: Route): History {
  return { past: [], current, future: [] };
}

export function visit(history: History, current: Route): History {
  return {
    past: [...history.past.slice(-99), history.current],
    current,
    future: [],
  };
}

export function travel(history: History, direction: -1 | 1): History {
  const { past, current, future } = history;
  const from = direction < 0 ? past : future;
  const next =
    from.at(-1) ??
    (direction < 0 && current.id ? { ...current, id: undefined } : undefined);
  if (!next) return history;
  // Die zuletzt angesehene Stufe soll auch nach dem Blättern sichtbar sein.
  const target =
    current.id && !next.id && current.filter === next.filter
      ? { ...next, anchor: current.id }
      : next;
  return direction < 0
    ? { past: past.slice(0, -1), current: target, future: [...future, current] }
    : {
        past: [...past, current],
        current: target,
        future: future.slice(0, -1),
      };
}

export function afterDelete(history: History, id: number): History {
  const previous = travel(history, -1);
  const keep = (entry: Route) => entry.id !== id;
  function remove(route: Route) {
    if (route.page === "Etiketten" && route.focus === id)
      return { ...route, focus: null };
    if (!route.selection?.has(id)) return route;
    const selection = new Set(route.selection);
    selection.delete(id);
    return { ...route, selection };
  }
  return {
    past: previous.past.filter(keep).map(remove),
    current: { ...remove(previous.current), id: undefined, anchor: undefined },
    future: previous.future.filter(keep).map(remove),
  };
}

export function mouseDirection(button: number) {
  if (button === 3) return -1;
  if (button === 4) return 1;
}

export function resultDirection(key: string) {
  if (key === "ArrowLeft" || key === "ArrowUp") return -1;
  if (key === "ArrowRight" || key === "ArrowDown") return 1;
}
