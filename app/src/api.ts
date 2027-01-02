import { language, locale, localizeError, type Language } from "./i18n.ts";
import { invoke } from "@tauri-apps/api/core";
import { useState, useEffect } from "react";
import type { Rule } from "./search";
import type { MineralEdits } from "./mineralEdits";
import type { FactField } from "./factFields";

export interface Place {
  id: number;
  name: string;
  country: string;
  count: number;
  lat: number | null;
  lon: number | null;
  locationSource?: string;
  locationKind?: "mine" | "locality" | "review";
}
export interface CustomField {
  id: number;
  name: string;
  kind: "number" | "text" | "multiline" | "date";
  unit: string;
  count: number;
  visible: boolean;
}
export type CustomValues = Record<string, string>;
export interface Meta {
  mineralEdits: MineralEdits;
  customFields: CustomField[];
  undoLocations: number;
  showHidden: boolean;
  /** Freigaben für KI-Assistenten und der Programmpfad für deren Einrichtung. */
  mcp: {
    access: "off" | "read" | "suggest";
    acquisition: boolean;
    customFields: boolean;
    htmlExportFolder: string | null;
    command: string;
  };
  count: number;
  onboarding: boolean;
  trashed: number;
  /** Warnschwelle für außergewöhnlich hohe Werte in Eurocent. */
  valueLimit: number | null;
  refs: number;
  photos: number;
  /** Fotoordner für „Fotos zuordnen“. */
  folder: string | null;
  /** Fotos, die der letzte Lauf keiner Stufe zuordnen konnte. */
  unassigned: number;
  minerals: [string, number][];
  places: Place[];
}
export interface Fields {
  code: string;
  mineral: string;
  place: string;
  form: string;
  companions: string;
  kind: string;
  source: string;
  year: string;
  price: string;
  cents: number | null;
  currency: "EUR" | "DM";
}
export interface Row extends Omit<Fields, "price"> {
  customValues: CustomValues;
  id: number;
  placeId: number | null;
  country: string;
  reference: boolean;
  photo: number | null;
  favorite: boolean;
  hidden: boolean;
}
export type LabelRow = Pick<
  Row,
  | "id"
  | "code"
  | "mineral"
  | "place"
  | "country"
  | "form"
  | "companions"
  | "year"
> & { provenance: string };
export type SpecimenLabel = {
  size: { width: number; height: number } | null;
  provenance: string;
};
export interface Detail {
  customValues: CustomValues;
  label: SpecimenLabel | null;
  id: number;
  reference: boolean;
  fields: Fields;
  country: string;
  placeId: number | null;
  original: Record<string, string> | null;
  photos: { id: number; path: string; favorite: boolean; hidden: boolean }[];
}
export type Filter = {
  q: string;
  rules: Rule[];
  sort: string;
  desc: boolean;
  photos: boolean;
};
export const initial: Filter = {
  q: "",
  rules: [],
  sort: "code",
  desc: false,
  photos: false,
};
export type Page =
  | "Sammlung"
  | "Fotos"
  | "Fundstellenkarte"
  | "Etiketten"
  | "KI-Vorschläge"
  | "Papierkorb"
  | "Einstellungen";
export type Features = {
  galleryEnabled: boolean;
  mapEnabled: boolean;
  labelsEnabled: boolean;
  excelEnabled: boolean;
  htmlEnabled: boolean;
};
export type Prefs = Features & {
  language: Language;
  theme: "light" | "dark" | "system";
  size: number;
  convert: boolean;
  atlas: boolean;
  mineralFacts: boolean;
  factFields: FactField[];
  locationSuggestions: boolean;
};
export type Notice = (text: string, error?: boolean) => void;

// Keep native error text until render for views that can change language in place.
export function rawRequest<T>(action: string, params: object = {}): Promise<T> {
  return invoke<T>("request", {
    req: { action, ...params },
    language: language(),
  });
}
export function request<T>(action: string, params: object = {}): Promise<T> {
  return rawRequest<T>(action, params).catch((error) => {
    throw localizeError(String(error));
  });
}
export const number = (n: number) => n.toLocaleString(locale());
export function amount(f: Pick<Fields, "cents" | "currency">, convert = false) {
  if (f.cents === null) return "";
  const dm = f.currency === "DM";
  const value = f.cents / 100;
  const original = value.toLocaleString(locale(), {
    minimumFractionDigits: f.cents % 100 ? 2 : 0,
  });
  const symbol = dm ? "DM" : "€";
  const formatted =
    language() === "en"
      ? (dm ? "DM " : "€") + original
      : original + " " + symbol;
  if (!dm || !convert) return formatted;
  const euros = (value / 1.95583)
    .toLocaleString(locale(), {
      style: "currency",
      currency: "EUR",
    })
    .replaceAll("\u00a0", " ");
  return formatted + " (≈ " + euros + ")";
}
export function useQuery<T>(
  action: string,
  params: object | null,
  version = 0,
  delay = 0,
  // Nach Änderungen am offenen Foto oder Fundort die Ansicht beim Nachladen behalten.
  revalidate: number | string = 0,
) {
  const key = JSON.stringify(params);
  const [result, set] = useState<{
    data?: T;
    error?: string;
    key: string;
    version: number;
  }>();
  useEffect(() => {
    if (key === "null") return;
    let live = true;
    const timer = setTimeout(
      () =>
        rawRequest<T>(action, JSON.parse(key))
          .then((data) => {
            if (live) set({ data, key, version });
          })
          .catch((e) => {
            if (live) set({ error: String(e), key, version });
          }),
      delay,
    );
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [key, action, version, delay, revalidate]);
  if (result?.key !== key || result.version !== version)
    return { data: undefined, error: undefined };
  return result.error
    ? { ...result, error: localizeError(result.error) }
    : result;
}
export const pickPhotos = () => request<string[]>("choosePhotos");
export function safeName(path: string) {
  return path.split(/[\\/]/).pop();
}
