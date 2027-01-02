import { propertyText } from "./propertyText.ts";
import { t, locale } from "./i18n.ts";
import { catalogueDate, englishNamesDate } from "./catalogue.ts";
import properties from "./properties.json" with { type: "json" };
import {
  resolveMineral,
  classificationsDate,
  type MineralEdits,
} from "./mineralEdits.ts";
import { handbook } from "./handbook.ts";
import { composition } from "./composition.ts";
import {
  classificationFields,
  fieldLabel,
  type FactField,
} from "./factFields.ts";
import { mineralClassName } from "./mineralClass.ts";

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
const reference: Record<string, Properties> = properties.entries;

export function mineralReference(
  name: string,
  edits: MineralEdits,
  savedKey?: string,
) {
  const resolved = resolveMineral(name, edits, savedKey);
  const { entry, edit } = resolved;
  const book = entry && handbook[entry.id];
  const extra = entry && reference[entry.id];
  const base = { ...resolved.base, density: book?.density ?? extra?.density };
  return {
    ...resolved,
    book,
    extra,
    base,
    values: { ...base, ...edit?.values },
  };
}

export type MineralReference = ReturnType<typeof mineralReference>;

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
    classifications: date(classificationsDate),
    properties: date(properties.date),
  };
}

// Das eingebettete QuickJS für MCP hat kein Intl. Die chemischen Größen
// verwenden dieselben Nachkommastellen bzw. signifikanten Ziffern wie die App.
export function chemistryFormat(style: "decimal" | "percent") {
  if (typeof Intl !== "undefined")
    return new Intl.NumberFormat(
      locale(),
      style === "percent"
        ? { style, maximumSignificantDigits: 4 }
        : { maximumFractionDigits: 4 },
    );
  return {
    format(value: number) {
      const percent = style === "percent";
      // Vor dem Runden dezimal verschieben, damit z. B. 540,62385
      // durch Gleitkomma-Multiplikation nicht unter die Hälfte rutscht.
      const rounded = percent
        ? Number((value * 100).toPrecision(4))
        : Math.round(Number(value + "e4")) / 10_000;
      const [whole, fraction] = String(rounded).split(".");
      const grouped = whole.replace(/\B(?=(\d{3})+(?!\d))/g, t(".", ","));
      return (
        grouped +
        (fraction ? t(",", ".") + fraction : "") +
        (percent ? t("\u00a0%", "%") : "")
      );
    },
  };
}

export function mineralInfo(
  name: string,
  fields: readonly FactField[],
  edits: MineralEdits = {},
) {
  const mineral = mineralReference(name, edits);
  if (!mineral.entry && !mineral.edit) return;
  const decimal = chemistryFormat("decimal");
  const {
    book,
    extra,
    values: { formula, density },
  } = mineral;
  const chemistry = fields.some(
    (f) => f === "composition" || f === "mass" || f === "atoms",
  )
    ? composition(formula)
    : undefined;
  const values: Partial<Record<FactField, string>> = {
    ...extra,
    ...book?.optics,
    ...mineral.values,
    density: density && density + " g/cm³",
    cell: book?.cell ?? extra?.cell,
    z: book?.z ?? extra?.z,
    mass: chemistry && decimal.format(chemistry.mass) + " u",
    atoms: chemistry && decimal.format(chemistry.atoms),
  };
  const showClass = fields.includes("mineralClass");
  function rows(keys: readonly FactField[]) {
    return keys.flatMap((field) => {
      const value = values[field];
      if (!value || !fields.includes(field)) return [];
      const label =
        field === "lapis" && mineral.lapisGroup
          ? t("Lapis-Gruppe", "Lapis group")
          : fieldLabel(field);
      const mineralClass = showClass && mineralClassName(field, value);
      return [
        {
          field,
          label,
          value: propertyText(field, value),
          ...(mineralClass && { mineralClass }),
        },
      ];
    });
  }
  const groups = [
    rows(["formula", "system", "mohs", "density"]),
    rows(classificationFields),
    rows(["symbol", "imaNumber", "imaStatus"]),
    rows(["point", "spaceGroup", "z", "cell"]),
    rows(["color", "streak", "lustre", "transparency"]),
    rows(["mass", "atoms"]),
  ].filter((group) => group.length);
  return { ...mineral, groups, chemistry };
}
