import { invoke } from "@tauri-apps/api/core";
import { useState, useEffect } from "react";
import type { Rule } from "./search";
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
export interface Meta {
  undoLocations: number;
  showHidden: boolean;
  count: number;
  onboarding: boolean;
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
  id: number;
  placeId: number | null;
  country: string;
  reference: boolean;
  photo: number | null;
  favorite: boolean;
  hidden: boolean;
}
export interface Detail {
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
  | "Papierkorb"
  | "Einstellungen";
export type Features = {
  galleryEnabled: boolean;
  mapEnabled: boolean;
  labelsEnabled: boolean;
  excelEnabled: boolean;
};
export type Prefs = Features & {
  theme: "light" | "dark" | "system";
  size: number;
  convert: boolean;
  atlas: boolean;
  mineralFacts: boolean;
  factFields: FactField[];
  locationSuggestions: boolean;
};
export type Notice = (text: string, error?: boolean) => void;

export function request<T>(action: string, params: object = {}): Promise<T> {
  return invoke("request", { req: { action, ...params } });
}
export const number = (n: number) => n.toLocaleString("de-DE");
export function amount(f: Pick<Fields, "cents" | "currency">, convert = false) {
  if (f.cents === null) return "";
  const dm = f.currency === "DM";
  const value = f.cents / 100;
  return (
    value.toLocaleString("de-DE", {
      minimumFractionDigits: f.cents % 100 ? 2 : 0,
    }) +
    (dm ? " DM" : " €") +
    (dm && convert
      ? " (≈ " +
        (value / 1.95583).toLocaleString("de-DE", {
          minimumFractionDigits: 2,
          maximumFractionDigits: 2,
        }) +
        " €)"
      : "")
  );
}
export function useQuery<T>(
  action: string,
  params: object | null,
  version = 0,
  delay = 0,
  // Nach Änderungen am offenen Foto oder Fundort die Ansicht beim Nachladen behalten.
  revalidate = 0,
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
        request<T>(action, JSON.parse(key))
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
  return result?.key === key && result.version === version
    ? result
    : { data: undefined, error: undefined };
}
export const pickPhotos = () => request<string[]>("choosePhotos");
export function safeName(path: string) {
  return path.split(/[\\/]/).pop();
}
