import type { LabelRow } from "../api";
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
