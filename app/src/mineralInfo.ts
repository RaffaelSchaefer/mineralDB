import catalogue from "./minerals.json" with { type: "json" };
import classifications from "./classifications.json" with { type: "json" };
import properties from "./properties.json" with { type: "json" };
import { mineralLookup } from "./minerals.ts";
import { handbook } from "./handbook.ts";
import { composition } from "./composition.ts";
import { fieldLabels, type FactField } from "./factFields.ts";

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
  catalogue.entries,
  (id) => !!(codes[id] || reference[id] || handbook[id]),
);
const decimal = new Intl.NumberFormat("de-DE", { maximumFractionDigits: 4 });

export const dates = {
  catalogue: catalogue.date.split("-").reverse().join("."),
  classifications: classifications.date.split("-").reverse().join("."),
  properties: properties.date.split("-").reverse().join("."),
};

export function mineralInfo(name: string, fields: readonly FactField[]) {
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
          ? "Lapis-Gruppe"
          : fieldLabels[field];
      return [{ field, label, value }];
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
