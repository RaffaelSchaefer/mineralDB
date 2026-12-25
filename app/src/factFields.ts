import { t } from "./i18n.ts";
export const fieldLabels = {
  formula: ["Formel", "Formula"],
  system: ["Kristallsystem", "Crystal system"],
  mohs: ["Mohs-Härte", "Mohs hardness"],
  density: ["Dichte", "Density"],
  lapis: ["Lapis-Systematik", "Lapis classification"],
  strunz: ["Strunz 9", "Strunz 9"],
  dana: ["Dana 8", "Dana 8"],
  symbol: ["IMA-Symbol", "IMA symbol"],
  imaNumber: ["IMA-Nummer", "IMA number"],
  imaStatus: ["IMA-Status", "IMA status"],
  point: ["Kristallklasse", "Crystal class"],
  spaceGroup: ["Raumgruppe", "Space group"],
  cell: ["Gitterparameter", "Unit cell parameters"],
  z: ["Formeleinheiten (Z)", "Formula units (Z)"],
  color: ["Farbe", "Color"],
  streak: ["Strichfarbe", "Streak"],
  lustre: ["Glanz", "Luster"],
  transparency: ["Transparenz", "Transparency"],
  mass: ["Formelmasse", "Formula mass"],
  atoms: ["Atome je Formeleinheit", "Atoms per formula unit"],
  composition: ["Zusammensetzung", "Composition"],
} as const;

export type FactField = keyof typeof fieldLabels;
export function fieldLabel(field: FactField) {
  const [de, en] = fieldLabels[field];
  return t(de, en);
}
export const fieldGroups = [
  [
    ["Grunddaten", "Basic properties"],
    ["formula", "system", "mohs", "density"],
  ],
  [
    ["Systematik", "Classification"],
    ["lapis", "strunz", "dana"],
  ],
  [
    ["Kristallographie", "Crystallography"],
    ["point", "spaceGroup", "cell", "z"],
  ],
  [
    ["Optik", "Optical properties"],
    ["color", "streak", "lustre", "transparency"],
  ],
  [
    ["Chemie", "Chemistry"],
    ["mass", "atoms", "composition"],
  ],
  [
    ["IMA", "IMA"],
    ["symbol", "imaNumber", "imaStatus"],
  ],
] as const satisfies readonly (readonly [
  readonly [string, string],
  readonly FactField[],
])[];

export const allFields = Object.keys(fieldLabels) as FactField[];
export const defaultFields: FactField[] = [
  "formula",
  "system",
  "mohs",
  "lapis",
  "strunz",
  "dana",
  "composition",
];

export function readFields(value: unknown): FactField[] {
  if (
    !Array.isArray(value) ||
    !value.every((field) => typeof field === "string")
  )
    return defaultFields;
  // Entfernte Felder verwerfen, ohne zuvor ausgeblendete Felder einzuschalten.
  return allFields.filter((field) => value.includes(field));
}
