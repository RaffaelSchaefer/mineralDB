import type { FactField } from "./factFields.ts";
import { language } from "./i18n.ts";

// Only translate controlled vocabulary from the bundled reference tables.
// Keep an unfamiliar description intact rather than translating fragments.
const terminology = new Map([
  ["kubisch", "cubic"],
  ["orthorhombisch", "orthorhombic"],
  ["monoklin", "monoclinic"],
  ["triklin", "triclinic"],
  ["amorph", "amorphous"],
  ["prismatisch", "prismatic"],
  ["hexakisoktaedrisch", "hexoctahedral"],
  ["skalenoedrisch", "scalenohedral"],
  ["scalenoedrisch", "scalenohedral"],
  ["pinakoidal", "pinacoidal"],
  ["tetraedrisch", "tetrahedral"],
  ["pentagondodekaedrisch", "pentagonal dodecahedral"],
  ["rhomboedrisch", "rhombohedral"],
  ["trapezoedrisch", "trapezohedral"],
  ["trapazoedrisch", "trapezohedral"],
  ["disdodekaedrisch", "diploidal"],
  ["disphenoidisch", "disphenoidal"],
  ["domatisch", "domatic"],
  ["sphenoidisch", "sphenoidal"],
  ["hexakistetraedrisch", "hextetrahedral"],
  ["pentagon", "pentagonal"],
  ["ikositetraedrisch", "icositetrahedral"],
  ["anerkannt", "approved"],
  ["ererbt", "grandfathered"],
  ["neu definiert", "redefined"],
  ["umbenannt", "renamed"],
  ["fragwürdig", "questionable"],
  ["diskreditiert", "discredited"],
  ["ohne Anerkennung veröffentlicht", "published without approval"],
  ["unbenannt, ungültig", "unnamed, invalid"],
  ["hypothetisch", "hypothetical"],
]);

const optics = new Map([
  [", ", ", "],
  [" bis ", " to "],
  [" und ", " and "],
  [" oder ", " or "],
  ["farblos", "colorless"],
  ["weiß", "white"],
  ["schwarz", "black"],
  ["gelb", "yellow"],
  ["grau", "gray"],
  ["braun", "brown"],
  ["hellgelb", "light yellow"],
  ["grün", "green"],
  ["stahlgrau", "steel gray"],
  ["rosa", "pink"],
  ["gelblich", "yellowish"],
  ["rot", "red"],
  ["blau", "blue"],
  ["dunkelbraun", "dark brown"],
  ["dunkelgrün", "dark green"],
  ["hellgrün", "light green"],
  ["orange", "orange"],
  ["bleigrau", "lead gray"],
  ["rötlichbraun", "reddish brown"],
  ["violett", "violet"],
  ["grauweiß", "grayish white"],
  ["grünlich", "greenish"],
  ["grünlichgelb", "greenish yellow"],
  ["smaragdgrün", "emerald green"],
  ["blaugrün", "blue-green"],
  ["bräunlich", "brownish"],
  ["gelbgrün", "yellow-green"],
  ["bräunlichgelb", "brownish yellow"],
  ["gelbbraun", "yellow-brown"],
  ["rotbraun", "red-brown"],
  ["rötlich", "reddish"],
  ["silberweiß", "silver-white"],
  ["hellbraun", "light brown"],
  ["hellblau", "light blue"],
  ["hellgrau", "light gray"],
  ["blassgelb", "pale yellow"],
  ["zitronengelb", "lemon yellow"],
  ["dunkelgrau", "dark gray"],
  ["gelblichgrün", "yellowish green"],
  ["dunkelblau", "dark blue"],
  ["grauschwarz", "grayish black"],
  ["olivgrün", "olive green"],
  ["zinnweiß", "tin white"],
  ["gelborange", "yellow-orange"],
  ["hellrosa", "light pink"],
  ["bläulichgrün", "bluish green"],
  ["eisenschwarz", "iron black"],
  ["bläulich", "bluish"],
  ["goldgelb", "golden yellow"],
  ["gelblichbraun", "yellowish brown"],
  ["silbergrau", "silver gray"],
  ["graugrün", "gray-green"],
  ["bräunlichschwarz", "brownish black"],
  ["orangebraun", "orange-brown"],
  ["grünlichweiß", "greenish white"],
  ["gelblichweiß", "yellowish white"],
  ["blassblau", "pale blue"],
  ["grünlichblau", "greenish blue"],
  ["blassgrün", "pale green"],
  ["honiggelb", "honey yellow"],
  ["Glasglanz", "vitreous"],
  ["Glas-", "vitreous"],
  ["Metallglanz", "metallic"],
  ["Diamantglanz", "adamantine"],
  ["matt", "dull"],
  ["Fettglanz", "greasy"],
  ["Harzglanz", "resinous"],
  ["Seidenglanz", "silky"],
  ["Perlglanz", "pearly"],
  ["Perlmuttglanz", "pearly"],
  ["Wachsglanz", "waxy"],
  ["metallisch", "metallic"],
  ["erdig", "earthy"],
  ["Halbmetallglanz", "submetallic"],
  ["schwacher Metallglanz", "weakly metallic"],
  ["Perlglanz auf Spaltflächen", "pearly on cleavage surfaces"],
  ["Glasglanz auf Prismenflächen", "vitreous on prism faces"],
  ["Fettglanz auf Bruchflächen", "greasy on fractures"],
  ["auch Perlmuttglanz", "also pearly"],
  ["durchsichtig", "transparent"],
  ["transparent", "transparent"],
  ["durchscheinend", "translucent"],
  ["undurchsichtig", "opaque"],
  ["undurchsichtig (opak)", "opaque"],
  ["opak", "opaque"],
  ["kantendurchscheinend", "translucent at the edges"],
  ["schwach durchscheinend", "slightly translucent"],
  ["halbdurchsichtig", "semitransparent"],
  ["durchscheinend in dünnen Schichten", "translucent in thin layers"],
  ["in dünnen Splittern durchscheinend", "translucent in thin fragments"],
  ["fast undurchsichtig", "nearly opaque"],
  ["kupfer- bis goldgelb", "copper-yellow to golden yellow"],
  ["grün- bis bläulichschwarz", "greenish black to bluish black"],
  [
    "silberweiß, grau bis schwarz anlaufend",
    "silver-white, tarnishing gray to black",
  ],
  [
    "frisch blassrosa, später kupferrot",
    "pale pink when fresh, later copper-red",
  ],
  ["außer in dünnsten Folien", "except in very thin sheets"],
  ["in reiner Form farblos", "colorless when pure"],
  ["violett auch schwärzlich", "violet or blackish"],
  ["alle Farben möglich", "all colors possible"],
  ["nie schwarz", "never black"],
  ["schwarz durch Gehalt an Eisensulfid", "black due to iron sulfide content"],
]);

export function propertyText(field: FactField, raw: string) {
  if (language() === "de") return raw;
  switch (field) {
    case "mohs":
    case "density":
    case "cell":
    case "z":
      return raw.replace(/(\d),(?=\d)/g, "$1.");
    case "spaceGroup":
      return raw.replaceAll("Nr. ", "No. ");
    case "imaStatus":
      return terminology.get(raw) ?? raw;
    case "system":
    case "point":
      return raw.replace(/\p{L}+/gu, (word) => terminology.get(word) ?? word);
    case "color":
    case "streak":
    case "lustre":
    case "transparency": {
      if (optics.has(raw)) return optics.get(raw)!;
      const parts = raw
        .split(/(, | bis | oder | und )/)
        .map((part) => optics.get(part));
      return parts.includes(undefined) ? raw : parts.join("");
    }
    default:
      return raw;
  }
}
