import type { CustomField, CustomValues } from "../api";
import { formatCustomValue } from "../customFields.ts";
import { t } from "../i18n.ts";
import type { Design } from "./design";

// Eine Textbox mit geordneten Verweisen, nie mit Werten der Beispielstufe.
// null steht für eine noch nicht zugeordnete Position nach dem Dateiimport.
export const separators = [" × ", " · ", " / ", ", ", " "];
export type CustomText = {
  ids: (number | null)[];
  separator: string;
  showName: boolean;
  showUnit: boolean;
};
export type LabelFields = ReadonlyMap<number, CustomField>;
type LabelValue = { name: string; unit: string; text: string };
export type LabelValues = ReadonlyMap<number, LabelValue>;

export function validCustomText(value: CustomText, limit: number) {
  return (
    !!value &&
    Array.isArray(value.ids) &&
    value.ids.length > 0 &&
    value.ids.length <= limit &&
    value.ids.every(
      (id) => id === null || (Number.isSafeInteger(id) && id > 0),
    ) &&
    separators.includes(value.separator) &&
    typeof value.showName === "boolean" &&
    typeof value.showUnit === "boolean" &&
    Object.keys(value).every((key) =>
      ["ids", "separator", "showName", "showUnit"].includes(key),
    )
  );
}

export function customTitle(custom: CustomText, fields: LabelFields) {
  return custom.ids
    .map(
      (id) => (id && fields.get(id)?.name) || t("Feld fehlt", "Missing field"),
    )
    .join(custom.separator);
}

// Nur die tatsächlich sichtbaren Verweise auflösen, unabhängig von Listenspalten.
export function usedFields(designs: Design[], fields: LabelFields) {
  const used = new Map<number, CustomField>();
  for (const design of designs)
    for (const item of design.items) {
      if (!item.visible || !item.custom) continue;
      for (const id of item.custom.ids) {
        const field = id && fields.get(id);
        if (field) used.set(field.id, field);
      }
    }
  return used;
}

export function missingFields(design: Design, fields: LabelFields) {
  return design.items.findIndex(
    (item) =>
      item.visible &&
      item.custom?.ids.some((id) => id === null || !fields.has(id)),
  );
}

export function labelValues(
  fields: LabelFields,
  values: CustomValues,
): LabelValues {
  const result = new Map<number, LabelValue>();
  for (const { id, name, kind, unit } of fields.values()) {
    const value = values[id]?.trim();
    if (value)
      result.set(id, {
        name,
        unit,
        text: formatCustomValue({ kind, unit: "" }, value),
      });
  }
  return result;
}

export function customText(custom: CustomText, values?: LabelValues) {
  const parts = custom.ids.flatMap((id) => {
    const part = id && values?.get(id);
    return part ? [part] : [];
  });
  if (!parts.length) return "";
  const { showName, showUnit, separator } = custom;
  const sharedUnit =
    showUnit && !showName && parts.every((p) => p.unit === parts[0].unit);
  return parts
    .map(({ name, text, unit }, i) => {
      const suffix =
        showUnit && unit && (!sharedUnit || i === parts.length - 1);
      return (showName ? name + ": " : "") + text + (suffix ? " " + unit : "");
    })
    .join(separator);
}
