import { t } from "../i18n.ts";
import type { Specimen } from "./design.ts";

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
