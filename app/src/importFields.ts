import { amount, type Fields } from "./api";
import { t } from "./i18n";
import { acquisitionKind } from "./search";
import type { Target, previewFields } from "./importMapping";

export function targetLabels(): Record<Target, string> {
  return {
    skip: t("Nur Originaldaten", "Original data only"),
    code: t("Nummer", "Number"),
    mineral: t("Mineral", "Mineral"),
    place: t("Fundort", "Locality"),
    companions: t("Paragenese", "Associated minerals"),
    form: t("Ausprägung", "Habit"),
    kind: t("Erwerbsart", "Acquisition type"),
    source: t("Quelle", "Source"),
    year: t("Jahr", "Year"),
    found: t("Funddatum", "Date found"),
    bought: t("Kaufdatum", "Purchase date"),
    traded: t("Tauschdatum", "Trade date"),
    price: t("Kauf-/Tauschpreis", "Purchase or trade price"),
    value: t("Wert", "Value"),
    photo: t("Fotoverweis", "Photo reference"),
  };
}

export function fieldValue(
  f: Fields,
  key: ReturnType<typeof previewFields>[number],
) {
  if (key === "value") return amount(f);
  return key === "kind" ? acquisitionKind(f.kind) : f[key];
}
