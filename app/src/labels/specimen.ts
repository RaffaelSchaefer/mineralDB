import type { CustomValues, LabelRow } from "../api";
import { labelValues, type LabelFields } from "./customText.ts";
import { resolveMineral, type MineralEdits } from "../mineralEdits.ts";
import { propertyText } from "../propertyText.ts";
import type { Specimen } from "./design";

function labelSpecimen(row: LabelRow, mineralEdits?: MineralEdits): Specimen {
  const { code, mineral, place, country, form, companions, year, provenance } =
    row;
  const { values, lapisGroup } = resolveMineral(mineral, mineralEdits);
  return {
    code,
    mineral,
    place,
    country,
    form,
    companions,
    year,
    provenance,
    formula: values.formula?.replace(/\s*\*\s*(?=[^*]*H₂O)/gu, "·") ?? "",
    system: propertyText("system", values.system ?? ""),
    lapis: values.lapis ?? "",
    lapisGroup,
    strunz: values.strunz ?? "",
  };
}

// Vorschläge und MCP erhalten ausschließlich mitgelieferte Kenndaten,
// selbst wenn in der Eingabe weitere Schlüssel vorhanden sind.
export function specimen(row: LabelRow): Specimen {
  return labelSpecimen(row);
}

export type LocalLabelRow = LabelRow & { customValues?: CustomValues };

export function labelQuery(ids: number[], fields?: LabelFields) {
  return fields?.size
    ? {
        action: "labelRowsWithFields",
        params: { ids, fieldIds: [...fields.keys()] },
      }
    : { action: "labelRows", params: { ids } };
}

export function localSpecimen(
  row: LocalLabelRow,
  fields?: LabelFields,
  mineralEdits?: MineralEdits,
  photo?: Specimen["photo"],
): Specimen {
  const entry = labelSpecimen(row, mineralEdits);
  if (photo !== undefined) entry.photo = photo;
  if (fields?.size && row.customValues)
    entry.custom = labelValues(fields, row.customValues);
  return entry;
}
