import { propertyText } from "./propertyText.ts";
import { t, locale } from "./i18n.ts";
import { catalogue, catalogueDate, englishNamesDate } from "./catalogue.ts";
import classifications from "./classifications.json" with { type: "json" };
import properties from "./properties.json" with { type: "json" };
import { mineralLookup } from "./minerals.ts";
import { handbook } from "./handbook.ts";
import { composition } from "./composition.ts";
import { fieldLabel, type FactField } from "./factFields.ts";

type Properties = Partial<
  Record<
    | "symbol"
    | "imaNumber"
    | "imaStatus"
    | "point"
    | "spaceGroup"
    | "density"
    | "color"
    | "streak"
    | "lustre"
    | "transparency"
    | "cell"
    | "z",
    string
  >
> & { revision?: number };
type Classification = {
  lapis?: string;
  lapisGroup?: string;
  strunz?: string;
  dana?: string;
};
const codes: Record<string, Classification> = classifications.entries;
const reference: Record<string, Properties> = properties.entries;
const lookup = mineralLookup(
  catalogue,
  (id) => !!(codes[id] || reference[id] || handbook[id]),
);

function date(value: string) {
  return new Date(value).toLocaleDateString(locale(), {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    timeZone: "UTC",
  });
}
export function dates() {
  return {
    catalogue: date(catalogueDate),
    english: date(englishNamesDate),
    classifications: date(classifications.date),
    properties: date(properties.date),
  };
}

export function mineralInfo(name: string, fields: readonly FactField[]) {
  const decimal = new Intl.NumberFormat(locale(), { maximumFractionDigits: 4 });
  const entry = lookup(name);
  if (!entry) return;
  const { id, formula, system, mohs } = entry;
  const code = codes[id];
  const book = handbook[id];
  const extra = reference[id];
  const density = book?.density ?? extra?.density;
  const chemistry = fields.some(
    (f) => f === "composition" || f === "mass" || f === "atoms",
  )
    ? composition(formula)
    : undefined;
  const values: Partial<Record<FactField, string>> = {
    ...extra,
    ...book?.optics,
    formula,
    system,
    mohs,
    density: density && density + " g/cm³",
    cell: book?.cell ?? extra?.cell,
    z: book?.z ?? extra?.z,
    lapis: code?.lapis ?? code?.lapisGroup,
    strunz: code?.strunz,
    dana: code?.dana,
    mass: chemistry && decimal.format(chemistry.mass) + " u",
    atoms: chemistry && decimal.format(chemistry.atoms),
  };
  function rows(keys: FactField[]) {
    return keys.flatMap((field) => {
      const value = values[field];
      if (!value || !fields.includes(field)) return [];
      const label =
        field === "lapis" && code?.lapisGroup
          ? t("Lapis-Gruppe", "Lapis group")
          : fieldLabel(field);
      return [{ field, label, value: propertyText(field, value) }];
    });
  }
  const groups = [
    rows(["formula", "system", "mohs", "density"]),
    rows(["lapis", "strunz", "dana"]),
    rows(["symbol", "imaNumber", "imaStatus"]),
    rows(["point", "spaceGroup", "z", "cell"]),
    rows(["color", "streak", "lustre", "transparency"]),
    rows(["mass", "atoms"]),
  ].filter((group) => group.length);
  return { entry, groups, chemistry, book, code, extra };
}
