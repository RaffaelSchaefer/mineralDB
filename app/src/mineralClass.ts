import type { FactField } from "./factFields.ts";
import { t } from "./i18n.ts";

type Name = readonly [de: string, en: string];
const elements: Name = ["Elemente", "Elements"];
const sulfides: Name = ["Sulfide und Sulfosalze", "Sulfides and sulfosalts"];
const halides: Name = ["Halogenide", "Halides"];
const oxides: Name = ["Oxide und Hydroxide", "Oxides and hydroxides"];
const phosphates: Name = [
  "Phosphate, Arsenate und Vanadate",
  "Phosphates, arsenates and vanadates",
];
const organic: Name = ["Organische Verbindungen", "Organic compounds"];

const lapis = new Map<string, Name>([
  ["I", elements],
  ["II", sulfides],
  ["III", halides],
  ["IV", oxides],
  ["V", ["Nitrate, Carbonate und Borate", "Nitrates, carbonates and borates"]],
  [
    "VI",
    [
      "Sulfate, Chromate, Molybdate und Wolframate",
      "Sulfates, chromates, molybdates and tungstates",
    ],
  ],
  ["VII", phosphates],
  ["VIII", ["Silikate", "Silicates"]],
  ["IX", organic],
]);

const strunz = new Map<number, Name>([
  [1, elements],
  [2, sulfides],
  [3, halides],
  [4, ["Oxide", "Oxides"]],
  [5, ["Carbonate und Nitrate", "Carbonates and nitrates"]],
  [6, ["Borate", "Borates"]],
  [7, ["Sulfate", "Sulfates"]],
  [8, phosphates],
  [9, ["Silikate und Germanate", "Silicates and germanates"]],
  [10, organic],
]);

// Dana 8 nummeriert Abteilungen. Bei Silikaten zählt der Strukturtyp.
// Quellen und Abgrenzung der Bereiche siehe scripts/classifications.md.
const dana: [first: number, last: number, name: Name][] = [
  [1, 1, elements],
  [2, 2, ["Sulfide", "Sulfides"]],
  [3, 3, ["Sulfosalze", "Sulfosalts"]],
  [4, 8, oxides],
  [9, 12, halides],
  [13, 17, ["Carbonate", "Carbonates"]],
  [18, 20, ["Nitrate", "Nitrates"]],
  [21, 23, ["Iodate", "Iodates"]],
  [24, 27, ["Borate", "Borates"]],
  [28, 32, ["Sulfate", "Sulfates"]],
  [33, 33, ["Selenate und Tellurate", "Selenates and tellurates"]],
  [
    34,
    34,
    ["Selenite, Tellurite und Sulfite", "Selenites, tellurites and sulfites"],
  ],
  [35, 36, ["Chromate", "Chromates"]],
  [37, 43, phosphates],
  [44, 44, ["Antimonate", "Antimonates"]],
  [
    45,
    46,
    [
      "Antimonite, Arsenite und Phosphite",
      "Antimonites, arsenites and phosphites",
    ],
  ],
  [47, 47, ["Vanadium-Oxysalze", "Vanadium oxysalts"]],
  [48, 49, ["Molybdate und Wolframate", "Molybdates and tungstates"]],
  [50, 50, ["Organische Minerale", "Organic minerals"]],
  [51, 54, ["Inselsilikate", "Nesosilicates"]],
  [55, 58, ["Gruppensilikate", "Sorosilicates"]],
  [59, 64, ["Ringsilikate", "Cyclosilicates"]],
  [65, 70, ["Ketten- und Bandsilikate", "Inosilicates"]],
  [71, 74, ["Schichtsilikate", "Phyllosilicates"]],
  [75, 77, ["Gerüstsilikate", "Tectosilicates"]],
  [78, 78, ["Unklassifizierte Silikate", "Unclassified silicates"]],
];

// Eigene Angaben sind Freitext. Nur eine einzelne vollständige Kennung
// (bei Lapis auch eine Gruppe) auswerten, nie bloß einen Zahlenanfang.
function lookup(field: FactField, code: string) {
  switch (field) {
    case "lapis": {
      const match = /^([IVX]+)\/[A-Z]\.\d{2}(?:-\d{2,3})?$/i.exec(code);
      if (match) return lapis.get(match[1].toUpperCase());
      return;
    }
    case "strunz": {
      const match = /^(0?[1-9]|10)\.[A-Z]{2}\.\d{2}[a-z]?$/i.exec(code);
      if (match) return strunz.get(Number(match[1]));
      return;
    }
    case "dana": {
      const match = /^(\d{1,2})([ab])?(?:\.\d{1,2}[a-z]?){3}$/i.exec(code);
      if (!match || (match[2] && match[1] !== "16")) return;
      const n = Number(match[1]);
      return dana.find(([first, last]) => first <= n && n <= last)?.[2];
    }
  }
}

export function mineralClassName(field: FactField, value: string) {
  const name = lookup(field, value.trim());
  return name ? t(...name) : undefined;
}
