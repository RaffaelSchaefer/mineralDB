import type { Prefs } from "./api";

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
  locationSuggestions: true,
};

export function getPrefs(): Prefs {
  try {
    return {
      ...defaultPrefs,
      ...JSON.parse(localStorage.getItem("prefs") ?? "{}"),
    };
  } catch {
    return defaultPrefs;
  }
}
