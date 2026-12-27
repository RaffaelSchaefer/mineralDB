import { t } from "../i18n.ts";
import type { Specimen } from "./design.ts";
import { labelValues, type LabelFields } from "./customText.ts";

export const sample = (): Specimen => ({
  code: "M-2043",
  mineral: t("Fluorit", "Fluorite"),
  companions: t("Baryt", "Barite"),
  place: t(
    "Grube Clara, Oberwolfach, Schwarzwald",
    "Clara Mine, Oberwolfach, Black Forest",
  ),
  country: t("Deutschland", "Germany"),
  form: t("Würfel", "Cube"),
  year: "2018",
  formula: "CaF₂",
  provenance: "",
  system: t("kubisch", "cubic"),
  strunz: "3.AB.25",
  lapis: "III/A.08-010",
});

export function localSample(fields: LabelFields): Specimen {
  const values: Record<number, string> = {};
  for (const { id, kind } of fields.values()) {
    values[id] =
      kind === "number"
        ? "12.5"
        : kind === "date"
          ? "2018-05-12"
          : t("Beispieltext", "Sample text");
  }
  return { ...sample(), custom: labelValues(fields, values) };
}
