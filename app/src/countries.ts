import type { Place } from "./api";
import type { Rule } from "./search";

export type Country = { name: string; places: number; count: number };

export function countryTotals(places: Place[]) {
  const totals = new Map<string, Country>();
  for (const { country, count } of places) {
    if (!country) continue;
    const total = totals.get(country) ?? { name: country, places: 0, count: 0 };
    total.places++;
    total.count += count;
    totals.set(country, total);
  }
  return totals;
}

export function locationRule(target: Place | string): Rule {
  return typeof target === "string"
    ? { field: "country", value: target, exclude: false }
    : { field: "place", value: String(target.id), exclude: false };
}
