import { t } from "./i18n.ts";
// CIAAW 2024, bei Intervallen der gekürzte Einzelwert. Siehe scripts/composition.md.
const elements: Record<string, [string, number, string?]> = {
  H: ["Wasserstoff", 1.008, "Hydrogen"],
  He: ["Helium", 4.002602],
  Li: ["Lithium", 6.94],
  Be: ["Beryllium", 9.0121831],
  B: ["Bor", 10.81, "Boron"],
  C: ["Kohlenstoff", 12.011, "Carbon"],
  N: ["Stickstoff", 14.007, "Nitrogen"],
  O: ["Sauerstoff", 15.999, "Oxygen"],
  F: ["Fluor", 18.998403162, "Fluorine"],
  Ne: ["Neon", 20.1797],
  Na: ["Natrium", 22.98976928, "Sodium"],
  Mg: ["Magnesium", 24.305],
  Al: ["Aluminium", 26.9815384, "Aluminum"],
  Si: ["Silicium", 28.085, "Silicon"],
  P: ["Phosphor", 30.973761998, "Phosphorus"],
  S: ["Schwefel", 32.06, "Sulfur"],
  Cl: ["Chlor", 35.45, "Chlorine"],
  Ar: ["Argon", 39.95],
  K: ["Kalium", 39.0983, "Potassium"],
  Ca: ["Calcium", 40.078],
  Sc: ["Scandium", 44.955907],
  Ti: ["Titan", 47.867, "Titanium"],
  V: ["Vanadium", 50.9415],
  Cr: ["Chrom", 51.9961, "Chromium"],
  Mn: ["Mangan", 54.938043, "Manganese"],
  Fe: ["Eisen", 55.845, "Iron"],
  Co: ["Cobalt", 58.933194],
  Ni: ["Nickel", 58.6934],
  Cu: ["Kupfer", 63.546, "Copper"],
  Zn: ["Zink", 65.38, "Zinc"],
  Ga: ["Gallium", 69.723],
  Ge: ["Germanium", 72.63],
  As: ["Arsen", 74.921595, "Arsenic"],
  Se: ["Selen", 78.971, "Selenium"],
  Br: ["Brom", 79.904, "Bromine"],
  Kr: ["Krypton", 83.798],
  Rb: ["Rubidium", 85.4678],
  Sr: ["Strontium", 87.62],
  Y: ["Yttrium", 88.905838],
  Zr: ["Zirconium", 91.222],
  Nb: ["Niob", 92.90637, "Niobium"],
  Mo: ["Molybdän", 95.95, "Molybdenum"],
  Ru: ["Ruthenium", 101.07],
  Rh: ["Rhodium", 102.90549],
  Pd: ["Palladium", 106.42],
  Ag: ["Silber", 107.8682, "Silver"],
  Cd: ["Cadmium", 112.414],
  In: ["Indium", 114.818],
  Sn: ["Zinn", 118.71, "Tin"],
  Sb: ["Antimon", 121.76, "Antimony"],
  Te: ["Tellur", 127.6, "Tellurium"],
  I: ["Iod", 126.90447, "Iodine"],
  Xe: ["Xenon", 131.293],
  Cs: ["Caesium", 132.90545196, "Cesium"],
  Ba: ["Barium", 137.327],
  La: ["Lanthan", 138.90547, "Lanthanum"],
  Ce: ["Cer", 140.116, "Cerium"],
  Pr: ["Praseodym", 140.90766, "Praseodymium"],
  Nd: ["Neodym", 144.242, "Neodymium"],
  Sm: ["Samarium", 150.36],
  Eu: ["Europium", 151.964],
  Gd: ["Gadolinium", 157.249],
  Tb: ["Terbium", 158.925354],
  Dy: ["Dysprosium", 162.5],
  Ho: ["Holmium", 164.930329],
  Er: ["Erbium", 167.259],
  Tm: ["Thulium", 168.934219],
  Yb: ["Ytterbium", 173.045],
  Lu: ["Lutetium", 174.96669],
  Hf: ["Hafnium", 178.486],
  Ta: ["Tantal", 180.94788, "Tantalum"],
  W: ["Wolfram", 183.84, "Tungsten"],
  Re: ["Rhenium", 186.207],
  Os: ["Osmium", 190.23],
  Ir: ["Iridium", 192.217],
  Pt: ["Platin", 195.084, "Platinum"],
  Au: ["Gold", 196.96657],
  Hg: ["Quecksilber", 200.592, "Mercury"],
  Tl: ["Thallium", 204.38],
  Pb: ["Blei", 207.2, "Lead"],
  Bi: ["Bismut", 208.9804, "Bismuth"],
  Th: ["Thorium", 232.0377],
  Pa: ["Protactinium", 231.03588],
  U: ["Uran", 238.02891, "Uranium"],
};

// Ganze Tausendstel auch beim Zusammenfassen von Teilbesetzungen.
type Counts = Map<string, number>;
const scale = 1000;
const closing: Record<string, string> = { "(": ")", "[": "]", "{": "}" };

function add(target: Counts, source: Counts, factor = "1") {
  const [whole, fraction = ""] = factor
    .replace(/[₀-₉]/gu, (digit) => String("₀₁₂₃₄₅₆₇₈₉".indexOf(digit)))
    .split(".");
  if (/^0\d/.test(whole) || fraction.length > 3) return false;
  const multiplier = Number(whole + fraction.padEnd(3, "0"));
  if (multiplier === 0) return false;
  for (const [symbol, count] of source) {
    const product = count * multiplier;
    if (!Number.isSafeInteger(product) || product % scale) return false;
    target.set(symbol, (target.get(symbol) ?? 0) + product / scale);
  }
  return true;
}

function component(text: string, total: Counts, allowCoefficient: boolean) {
  let pos = 0;
  function take(pattern: RegExp) {
    const token = pattern.exec(text.slice(pos))?.[0];
    if (token) pos += token.length;
    return token;
  }

  function group(end = "", depth = 0): Counts | undefined {
    const counts: Counts = new Map();
    while (pos < text.length && text[pos] !== end) {
      const symbol = take(/^[A-Z][a-z]?/);
      let term: Counts | undefined;
      if (symbol) {
        if (!elements[symbol]) return;
        term = new Map([[symbol, scale]]);
      } else {
        const close = closing[text[pos++]];
        if (!close || depth >= 16) return;
        term = group(close, depth + 1);
        if (!term) return;
      }

      // Fe³⁺₂ und Fe₂³⁺ zählen je zwei Fe. Fe₂+ und Te₄⁺ sind mehrdeutig.
      const charge = take(/^[¹²³⁴⁵⁶⁷⁸⁹]?[⁺⁻]/u);
      const count = take(/^(?:[₀-₉]+(?:\.[₀-₉]+)?|\d+)/u);
      if (!charge && count) take(/^[¹²³⁴⁵⁶⁷⁸⁹][⁺⁻]/u);
      if (!add(counts, term, count)) return;
      take(/^\s+/);
    }
    if (!counts.size || (end && text[pos++] !== end)) return;
    return counts;
  }

  const coefficient = allowCoefficient
    ? take(/^[\d₀-₉]+(?:\.[\d₀-₉]+)?/u)
    : undefined;
  if (coefficient) take(/^\s+/);
  const counts = group();
  return counts && add(total, counts, coefficient);
}

/** Theoretische Zusammensetzung pro Formeleinheit, Masse in u. */
export function composition(formula?: string) {
  if (!formula || formula.length > 512) return;
  const parts = formula
    .trim()
    .replace(/^[αβγ]-/u, "")
    .split(/\s*[·⋅∙·*]\s*/u);
  // Zwei lose Elementsymbole wie bei Elektron (Au·Ag) belegen kein 1:1-Verhältnis.
  if (parts.length > 1 && parts.every((part) => /^[A-Z][a-z]?$/.test(part)))
    return;
  const counts: Counts = new Map();
  for (const part of parts) {
    if (!component(part, counts, parts.length > 1)) return;
  }

  let atoms = 0;
  let mass = 0;
  for (const [symbol, count] of counts) {
    atoms += count;
    mass += (count / scale) * elements[symbol][1];
  }
  if (!Number.isSafeInteger(atoms)) return;
  return {
    mass,
    atoms: atoms / scale,
    elements: Array.from(counts, ([symbol, count]) => {
      const [name, weight, en] = elements[symbol];
      return {
        symbol,
        name: t(name, en ?? name),
        count: count / scale,
        massPercent: (((count / scale) * weight) / mass) * 100,
        atomPercent: (count / atoms) * 100,
      };
    }),
  };
}
