import { fieldGroups } from "./factFields.ts";
import { t } from "./i18n.ts";
import type { EditableFact, MineralValues } from "./mineralEdits.ts";

export const editableFields = [...fieldGroups[0][1], ...fieldGroups[1][1]];

function normalize(field: EditableFact, input: string) {
  const value = input.trim();
  if ((field !== "mohs" && field !== "density") || value.length > 100)
    return value;
  return value.replaceAll(".", ",").replace(/\s*[-–—−]\s*/gu, "–");
}

function validate(field: EditableFact, value: string) {
  if (Array.from(value).length > (field === "formula" ? 512 : 100))
    return t("Die Angabe ist zu lang.", "This value is too long.");
  if (field !== "mohs" && field !== "density") return;
  const [min, max = min] = value.replaceAll(",", ".").split("–").map(Number);
  if (!/^\d+(,\d+)?(–\d+(,\d+)?)?$/.test(value) || min <= 0 || min > max)
    return t(
      "Gib eine positive Zahl oder einen Bereich ein, z. B. 3–4.",
      "Enter a positive number or range, e.g. 3–4.",
    );
  if (field === "mohs" && (min < 1 || max > 10))
    return t(
      "Die Mohs-Härte liegt zwischen 1 und 10.",
      "Mohs hardness ranges from 1 to 10.",
    );
}

// Nur bewusst bearbeitete Felder auswerten. Auch wenn ein neuer Katalogwert
// inzwischen gleich ist, bleibt eine frühere Angabe bis zum Zurücksetzen erhalten.
export function mineralDraft(
  base: MineralValues,
  previous: MineralValues,
  inputs: MineralValues,
) {
  const values = { ...previous };
  const errors: MineralValues = {};
  for (const field of editableFields) {
    const input = inputs[field];
    if (input === undefined) continue;
    const value = normalize(field, input);
    if (!value || value === base[field]) {
      delete values[field];
      continue;
    }
    const error = validate(field, value);
    if (error) errors[field] = error;
    values[field] = value;
  }
  return {
    values,
    errors,
    hasValues: Object.keys(values).length > 0,
    changed: editableFields.some((field) => previous[field] !== values[field]),
  };
}
