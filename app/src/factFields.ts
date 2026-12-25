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
  morphology: "Morphologie in 3D",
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
  ["Modelle und Diagramme", ["morphology", "reflectance", "diffraction"]],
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
  "morphology",
  "reflectance",
  "diffraction",
];

export function readFields(value: unknown): FactField[] {
  if (!Array.isArray(value)) return defaultFields;
  const valid = allFields.filter((field) => value.includes(field));
  return value.length && !valid.length ? defaultFields : valid;
}
