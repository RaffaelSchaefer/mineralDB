// Einmaliger Datenabzug bei der Pflege der App. Weder Build noch App brauchen Netz.
import { writeFile } from "node:fs/promises";

// Mineralarten, Varietäten, Mineralgruppen und -reihen. Einige Varietäten
// (Rauchquarz, Hessonit) haben bei Wikidata keine passende P31-Angabe.
const selection = `
  { VALUES ?class { wd:Q12089225 wd:Q7946 wd:Q429795 wd:Q1936581 wd:Q3965281 }
    ?item wdt:P31 ?class }
  UNION { VALUES ?item { wd:Q429935 wd:Q3501357 } }
`;

async function query(sparql) {
  const url = new URL("https://query.wikidata.org/sparql");
  url.searchParams.set("query", sparql);
  const response = await fetch(url, {
    headers: {
      Accept: "application/sparql-results+json",
      "User-Agent":
        "CrystalJourney/0.3 (https://github.com/RaffaelSchaefer/mineralDB)",
    },
    signal: AbortSignal.timeout(100_000),
  });
  if (!response.ok) throw new Error(`Wikidata HTTP ${response.status}`);
  const { results } = await response.json();
  return results.bindings;
}

const rows =
  await query(`SELECT DISTINCT ?item ?name ?formula ?system ?mohs ?low ?high WHERE {
  ${selection}
  ?item rdfs:label ?name FILTER(LANG(?name)="de")
  OPTIONAL { ?item wdt:P274 ?formula }
  OPTIONAL { ?item wdt:P556 ?system }
  OPTIONAL {
    ?item p:P1088 ?statement .
    ?statement a wikibase:BestRank ; psv:P1088 ?value .
    ?value wikibase:quantityAmount ?mohs .
    OPTIONAL { ?value wikibase:quantityLowerBound ?low ; wikibase:quantityUpperBound ?high }
  }
}`);

const synonyms = await query(`SELECT DISTINCT ?item ?alias WHERE {
  ${selection}
  ?item skos:altLabel ?alias FILTER(LANG(?alias)="de")
}`);

const english = await query(`SELECT DISTINCT ?item ?name WHERE {
  ${selection}
  ?item rdfs:label ?name FILTER(LANG(?name)="en")
}`);

const systems = {
  Q624543: "monoklin",
  Q648961: "orthorhombisch",
  Q588274: "trigonal",
  Q376927: "triklin",
  Q473227: "kubisch",
  Q3006714: "kubisch",
  Q663314: "hexagonal",
  Q503601: "tetragonal",
  Q103382: "amorph",
};

// Diese beiden Referenzminerale haben in Wikidata abweichende Messwerte.
// Für die Mohs-Skala gelten die Stufen der Ritzminerale.
// https://www.nps.gov/articles/mohs-hardness-scale.htm
const scale = { Q171917: 3, Q178397: 5 };
const idOf = (term) => term?.value.split("/").at(-1);
const minerals = new Map();
for (const row of rows) {
  const id = idOf(row.item);
  const entry = minerals.get(id) ?? {
    id,
    name: row.name.value,
    formulas: new Set(),
    systems: new Set(),
    hardness: new Set(),
    aliases: new Set(),
  };
  if (row.formula) entry.formulas.add(row.formula.value.trim());
  const system = systems[idOf(row.system)];
  // Für Talk widerspricht „hexagonal“ dem Handbook of Mineralogy.
  // https://handbookofmineralogy.org/pdfs/talc.pdf
  if (system && !(id === "Q134583" && system === "hexagonal"))
    entry.systems.add(system);
  if (row.mohs) {
    const min = Number((row.low ?? row.mohs).value);
    const max = Number((row.high ?? row.mohs).value);
    if (1 <= min && min <= max && max <= 10) {
      entry.hardness.add(min === max ? String(min) : `${min}–${max}`);
    }
  }
  minerals.set(id, entry);
}
for (const { item, alias } of synonyms) {
  const name = alias.value.trim();
  if (name.length >= 4 && !/^IMA\s*\d/i.test(name))
    minerals.get(idOf(item))?.aliases.add(name);
}

// Den Namen ohne chemisches Suffix führt Wikidata teils nur bei einer von
// mehreren Arten („Fluorapophyllit“ bei Fluorapophyllit-(K), nicht bei -(Na)).
// Alle Arten mit diesem Stamm erhalten ihn, damit er mehrdeutig bleibt.
// Gruppen und Reihen wie „Gismondin-Serie“ haben kein solches Suffix.
const suffix = /-(?:\([^()]+\)|(?:[A-Z][a-z]?[\d₀-₉]*)+)$/;
const stems = Map.groupBy(
  [...minerals.values()].filter(({ name }) => suffix.test(name)),
  ({ name }) => name.replace(suffix, ""),
);
for (const [stem, species] of stems) {
  if (species.some(({ aliases }) => aliases.has(stem)))
    for (const { aliases } of species) aliases.add(stem);
}

// Widersprüchliche Angaben nicht nach der zufälligen Abfragereihenfolge auswählen.
const unique = (values) => (values.size === 1 ? [...values][0] : undefined);
const compareText = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
const entries = [];
for (const [id, entry] of minerals) {
  const { name, formulas, systems: crystals, hardness, aliases } = entry;
  const formula = unique(formulas);
  const system = [...crystals].sort(compareText).join(" / ");
  const mohs = (scale[id]?.toString() ?? unique(hardness))?.replaceAll(
    ".",
    ",",
  );
  entries.push({
    id,
    name,
    formula,
    system: system || undefined,
    mohs,
    aliases: [...aliases].sort(compareText),
  });
}
entries.sort((a, b) => Number(a.id.slice(1)) - Number(b.id.slice(1)));
if (entries.length < 6000 || synonyms.length < 4000)
  throw new Error(
    "Unvollständige Wikidata-Antwort. Bisherige Datei bleibt erhalten.",
  );

const englishById = new Map(
  english.map(({ item, name }) => [idOf(item), name.value.trim()]),
);
const names = Object.fromEntries(
  entries.flatMap(({ id, name }) => {
    const label = englishById.get(id);
    return label && label.toLowerCase() !== name.toLowerCase()
      ? [[id, label]]
      : [];
  }),
);
if (Object.keys(names).length < 6000)
  throw new Error("Unvollständige englische Mineralnamen.");
const date = new Date().toISOString().slice(0, 10);
const lines = entries.map((entry) => JSON.stringify(entry)).join(",\n");
await writeFile(
  new URL("../src/minerals.json", import.meta.url),
  `{"date":"${date}","entries":[\n${lines}\n]}\n`,
);

await writeFile(
  new URL("../src/mineralNames.en.json", import.meta.url),
  JSON.stringify({ date, names }, null, 2) + "\n",
);
console.log(`${entries.length} Einträge vom ${date} gespeichert.`);
