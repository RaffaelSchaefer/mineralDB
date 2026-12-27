import type { CustomField } from "./api";
import { t } from "./i18n.ts";
import { customKey, searchFieldLabel, type CustomKey } from "./search.ts";

type Column =
  | {
      key: "code" | "mineral" | "companions" | "form" | "place" | "country";
      label: string;
      fallback?: string;
      field?: never;
    }
  | {
      key: CustomKey;
      label: string;
      field: CustomField;
      fallback?: never;
    };

// Auch bei langen Namen bleiben die Spalten auf einem kleinen Bildschirm lesbar.
// Die Breiten in em wachsen mit der in der App gewählten Schriftgröße.
const minimum = { number: 8, date: 10, text: 13, multiline: 18 };

export function collectionColumns(fields: CustomField[]) {
  const visible = fields.filter((field) => field.visible);
  const widths = visible.map(({ name, kind, unit }) =>
    Math.min(
      22,
      Math.max(
        minimum[kind],
        Math.ceil(name.length * 0.6) + 3,
        6 + Math.ceil(unit.length * 0.6),
      ),
    ),
  );
  const columns: Column[] = [
    {
      key: "code",
      label: t("Nummer", "Number"),
      fallback: t("Ohne Nummer", "No number"),
    },
    {
      key: "mineral",
      label: searchFieldLabel("mineral"),
      fallback: t("Ohne Namen", "Unnamed"),
    },
    ...visible.map((field) => ({
      key: customKey(field),
      label: field.name,
      field,
    })),
    { key: "companions", label: searchFieldLabel("companions") },
    { key: "form", label: searchFieldLabel("form") },
    { key: "place", label: searchFieldLabel("place") },
    { key: "country", label: searchFieldLabel("country") },
  ];
  return {
    columns,
    style: visible.length
      ? {
          "--custom-columns": widths.map((width) => `${width}em`).join(" "),
          "--custom-width": `${widths.reduce((sum, width) => sum + width, 0)}em`,
        }
      : undefined,
  };
}
