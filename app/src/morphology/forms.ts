export const formNames = {
  cube: "Würfel",
  octahedron: "Oktaeder",
  cuboctahedron: "Kuboktaeder",
  pyritohedron: "Pyritoeder",
  dodecahedron: "Rhombendodekaeder",
  trapezohedron: "Leucitoeder",
  tetrahedron: "Tetraeder",
  quartz: "Prisma mit Spitze",
  doubleQuartz: "Doppelender",
  rhombohedron: "Rhomboeder",
  hexagonal: "Sechsseitiges Prisma",
  tablet: "Sechsseitige Tafel",
  apatite: "Prisma mit Spitzen",
  zircon: "Prisma mit Spitzen",
  dipyramid: "Tetragonale Dipyramide",
  tetragonal: "Quadratisches Prisma",
  orthorhombic: "Quader",
  monoclinic: "Monoklines Prisma",
  triclinic: "Triklines Prisma",
};

export type Form = keyof typeof formNames;

const quartz = ["quartz", "doubleQuartz"] as const;
const garnet = ["dodecahedron", "trapezohedron"] as const;
const cubic = ["cube", "octahedron", "dodecahedron"] as const;

// Auswahl nach „Crystal Data“ im Handbook of Mineralogy (Mineralogical
// Society of America), nach Wikidata-ID statt nach unscharfen Namensmustern.
// Die Farbe dient nur der Illustration, nicht der Bestimmung einer Stufe.
type Model = { forms: readonly Form[]; color: string };
const minerals = new Map<string, Model>([
  [
    "Q50769",
    { forms: ["pyritohedron", "cube", "octahedron"], color: "#d0ad5b" },
  ], // Pyrit
  ["Q102151", { forms: cubic, color: "#9175d5" }], // Fluorit
  ["Q1057174", { forms: cubic, color: "#a6b0bd" }], // Silber
  ["Q583353", { forms: cubic, color: "#c6784e" }], // Kupfer
  [
    "Q898406",
    { forms: ["octahedron", "dodecahedron", "cube"], color: "#e5aa32" },
  ], // Gold
  [
    "Q37559",
    { forms: ["cube", "cuboctahedron", "octahedron"], color: "#778399" },
  ], // Galenit
  [
    "Q5283",
    { forms: ["octahedron", "dodecahedron", "cube"], color: "#b4d7ed" },
  ], // Diamant
  ["Q5314", { forms: ["cube", "octahedron"], color: "#d8abaa" }], // Halit
  [
    "Q181395",
    { forms: ["octahedron", "dodecahedron", "cube"], color: "#4b5361" },
  ], // Magnetit
  ["Q191310", { forms: ["octahedron", "dodecahedron"], color: "#c1405f" }], // Spinell
  ["Q105006", { forms: ["tetrahedron", "dodecahedron"], color: "#a26035" }], // Sphalerit
  ["Q105368", { forms: garnet, color: "#ad3d49" }], // Granatgruppe
  ["Q273663", { forms: garnet, color: "#9b3542" }], // Almandin
  ["Q280913", { forms: garnet, color: "#a77941" }], // Andradit
  ["Q220373", { forms: garnet, color: "#93ac53" }], // Grossular
  ["Q409733", { forms: garnet, color: "#248360" }], // Uwarowit
  ["Q20653385", { forms: garnet, color: "#d2773f" }], // Spessartin
  ["Q43010", { forms: quartz, color: "#a8ccda" }], // Quarz
  ["Q2050687", { forms: quartz, color: "#bdd8e4" }], // Bergkristall
  ["Q79058", { forms: quartz, color: "#9964c2" }], // Amethyst
  ["Q429935", { forms: quartz, color: "#937d6a" }], // Rauchquarz
  ["Q334719", { forms: quartz, color: "#e4b453" }], // Citrin
  ["Q171917", { forms: ["rhombohedron", "tablet"], color: "#dfbd8c" }], // Calcit
  ["Q103480", { forms: ["hexagonal", "tablet"], color: "#62bba5" }], // Beryll
  ["Q416275", { forms: ["apatite", "hexagonal"], color: "#57aac0" }], // Fluorapatit
  ["Q178928", { forms: ["zircon"], color: "#bc7953" }], // Zirkon
  ["Q413357", { forms: ["dipyramid"], color: "#50678d" }], // Anatas
]);

const examples = new Map<string, Form>([
  ["kubisch", "cube"],
  ["tetragonal", "tetragonal"],
  ["trigonal", "rhombohedron"],
  ["hexagonal", "hexagonal"],
  ["orthorhombisch", "orthorhombic"],
  ["monoklin", "monoclinic"],
  ["triklin", "triclinic"],
]);

type MineralKey = { id: string; system?: string };

export function hasMorphology({ id, system = "" }: MineralKey): boolean {
  return minerals.has(id) || examples.has(system);
}

export function modelFor({ id, system = "" }: MineralKey) {
  const mineral = minerals.get(id);
  if (mineral) return { ...mineral, example: false };
  const example = examples.get(system);
  if (example) return { forms: [example], color: "#579aba", example: true };
}
