import type { CustomField } from "./api";

type Labels = readonly [de: string, en: string];

export const fieldKinds = {
  text: ["Text", "Text"],
  multiline: ["Mehrzeiliger Text", "Multiline text"],
  number: ["Zahl", "Number"],
  date: ["Datum", "Date"],
} as const satisfies Record<CustomField["kind"], Labels>;

export const customFieldTemplates = [
  { name: ["Länge", "Length"], kind: "number", unit: "mm" },
  { name: ["Breite", "Width"], kind: "number", unit: "mm" },
  { name: ["Höhe", "Height"], kind: "number", unit: "mm" },
  { name: ["Gewicht", "Weight"], kind: "number", unit: "g" },
  { name: ["Beschreibung", "Description"], kind: "multiline", unit: "" },
  { name: ["Aufbewahrungsort", "Storage location"], kind: "text", unit: "" },
  { name: ["Erwerbsdatum", "Acquisition date"], kind: "date", unit: "" },
] as const satisfies {
  name: Labels;
  kind: CustomField["kind"];
  unit: string;
}[];
