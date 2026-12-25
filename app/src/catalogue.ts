import data from "./minerals.json" with { type: "json" };
import english from "./mineralNames.en.json" with { type: "json" };
import type { Mineral } from "./minerals.ts";

const names: Record<string, string> = english.names;
export const catalogue: Mineral[] = data.entries.map((entry) => ({
  ...entry,
  english: names[entry.id],
}));
export const catalogueDate = data.date;
export const englishNamesDate = english.date;
