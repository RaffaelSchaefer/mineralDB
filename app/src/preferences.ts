import type { Prefs } from "./api";
import { defaultFields, readFields } from "./factFields.ts";

export const defaultPrefs: Prefs = {
  galleryEnabled: true,
  mapEnabled: true,
  labelsEnabled: true,
  excelEnabled: true,
  theme: "light",
  size: 1,
  convert: true,
  atlas: false,
  mineralFacts: true,
  factFields: defaultFields,
  locationSuggestions: true,
};

export function getPrefs(): Prefs {
  try {
    const stored = JSON.parse(localStorage.getItem("prefs") ?? "{}");
    return {
      ...defaultPrefs,
      ...stored,
      factFields: readFields(stored?.factFields),
    };
  } catch {
    return defaultPrefs;
  }
}
