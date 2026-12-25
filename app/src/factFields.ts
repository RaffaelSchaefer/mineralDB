export const fieldLabels = {
  formula: "Formel",
  system: "Kristallsystem",
  mohs: "Mohs-Härte",
  density: "Dichte",
  lapis: "Lapis-Systematik",
  strunz: "Strunz 9",
  dana: "Dana 8",
  symbol: "IMA-Symbol",
  imaNumber: "IMA-Nummer",
  imaStatus: "IMA-Status",
  point: "Kristallklasse",
  spaceGroup: "Raumgruppe",
  cell: "Gitterparameter",
  z: "Formeleinheiten (Z)",
  color: "Farbe",
  streak: "Strichfarbe",
  lustre: "Glanz",
  transparency: "Transparenz",
  mass: "Formelmasse",
  atoms: "Atome je Formeleinheit",
  composition: "Zusammensetzung",
  reflectance: "Reflexionsspektrum",
  diffraction: "Pulverdiffraktion",
};

export type FactField = keyof typeof fieldLabels;
export const fieldGroups = [
  ["Grunddaten", ["formula", "system", "mohs", "density"]],
  ["Systematik", ["lapis", "strunz", "dana"]],
  ["Kristallographie", ["point", "spaceGroup", "cell", "z"]],
  ["Optik", ["color", "streak", "lustre", "transparency"]],
  ["Chemie", ["mass", "atoms", "composition"]],
  ["IMA", ["symbol", "imaNumber", "imaStatus"]],
  ["Diagramme", ["reflectance", "diffraction"]],
] as const satisfies readonly (readonly [string, readonly FactField[]])[];

export const allFields = Object.keys(fieldLabels) as FactField[];
export const defaultFields: FactField[] = [
  "formula",
  "system",
  "mohs",
  "lapis",
  "strunz",
  "dana",
  "composition",
  "reflectance",
  "diffraction",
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
