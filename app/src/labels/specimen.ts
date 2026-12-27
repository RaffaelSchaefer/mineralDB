import type { CustomValues, LabelRow } from "../api";
import { labelValues, type LabelFields } from "./customText.ts";
import { mineralLookup } from "../minerals.ts";
import { catalogue } from "../catalogue.ts";
import { propertyText } from "../propertyText.ts";
import classifications from "../classifications.json" with { type: "json" };
import type { Specimen } from "./design";

const codes: Record<
  string,
  { lapis?: string; lapisGroup?: string; strunz?: string; dana?: string }
> = classifications.entries;
const lookup = mineralLookup(catalogue, (id) => !!codes[id]);

export function specimen(row: LabelRow): Specimen {
  const { code, mineral, place, country, form, companions, year, provenance } =
    row;
  const entry = lookup(mineral);
  const classification = entry && codes[entry.id];
  return {
    code,
    mineral,
    place,
    country,
    form,
    companions,
    year,
    provenance,
    formula: entry?.formula?.replace(/\s*\*\s*(?=[^*]*H₂O)/gu, "·") ?? "",
    system: propertyText("system", entry?.system ?? ""),
    lapis: classification?.lapis ?? classification?.lapisGroup ?? "",
    lapisGroup: !!classification?.lapisGroup,
    strunz: classification?.strunz ?? "",
  };
}

// Dieser Pfad ist nur für lokale Designs. Vorschläge und MCP verwenden
// weiterhin specimen(), auch wenn die Eingabe zusätzliche Schlüssel enthält.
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
): Specimen {
  const entry = specimen(row);
  if (fields?.size && row.customValues)
    entry.custom = labelValues(fields, row.customValues);
  return entry;
}
