import type { Features, Filter, Page } from "./api";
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
  job?: LabelJob;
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
    if (!route.selection?.has(id) && !route.job?.ids.includes(id)) return route;
    const selection = new Set(route.selection);
    selection.delete(id);
    return {
      ...route,
      selection,
      job: route.job && {
        ...route.job,
        ids: route.job.ids.filter((i) => i !== id),
      },
    };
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
