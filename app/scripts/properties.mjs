// Wartungslauf nach classifications.mjs, verwendet dieselben öffentlichen Artikelversionen.
import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import minerals from "../src/minerals.json" with { type: "json" };

const cache = process.argv[2];
if (!cache) throw Error("Pfad zum Cache von classifications.mjs fehlt");

async function query(key, sparql) {
  const file = join(cache, "properties-" + key + ".json");
  try {
    return JSON.parse(await readFile(file, "utf8"));
  } catch (e) {
    if (e.code !== "ENOENT") throw e;
  }
  const url = new URL("https://query.wikidata.org/sparql");
  url.searchParams.set("query", sparql);
  const response = await fetch(url, {
    headers: {
      Accept: "application/sparql-results+json",
      "User-Agent":
        "CrystalJourney/0.4 (https://github.com/RaffaelSchaefer/mineralDB)",
    },
    signal: AbortSignal.timeout(100_000),
  });
  if (!response.ok) throw Error("Wikidata HTTP " + response.status);
  const { results } = await response.json();
  const rows = results.bindings.map((row) =>
    Object.fromEntries(
      Object.entries(row).map(([field, term]) => [
        field,
        term.value.replace("http://www.wikidata.org/entity/", ""),
      ]),
    ),
  );
  await writeFile(file, JSON.stringify(rows));
  return rows;
}

const metadata = await query(
  "metadata",
  `SELECT DISTINCT ?item ?group ?n ?point ?ima ?symbol ?code WHERE {
  ?item wdt:P31 wd:Q12089225 .
  OPTIONAL { ?item wdt:P690 ?group . OPTIONAL { ?group wdt:P9733 ?n } }
  OPTIONAL { ?item wdt:P589 ?point }
  OPTIONAL { ?item wdt:P579 ?ima }
  OPTIONAL { ?item wdt:P10113 ?symbol }
  OPTIONAL { ?item wdt:P484 ?code }
}`,
);
const names = await query(
  "names",
  `SELECT DISTINCT ?v ?vLabel WHERE {
  VALUES ?prop { wdt:P589 wdt:P690 wdt:P579 }
  ?item wdt:P31 wd:Q12089225; ?prop ?v.
  SERVICE wikibase:label {bd:serviceParam wikibase:language "de,en".}
}`,
);
const densities = await query(
  "density",
  `SELECT DISTINCT ?item ?density ?unit ?low ?high WHERE {
  ?item wdt:P31 wd:Q12089225; p:P2054 ?s.
  ?s a wikibase:BestRank; psv:P2054 ?v.
  ?v wikibase:quantityAmount ?density; wikibase:quantityUnit ?unit.
  OPTIONAL { ?v wikibase:quantityLowerBound ?low; wikibase:quantityUpperBound ?high }
}`,
);

const vocabulary = new Map(names.map((row) => [row.v, row.vLabel]));
const status = {
  Q13406835: "anerkannt",
  Q13406846: "ererbt",
  Q13406872: "neu definiert",
  Q13406860: "umbenannt",
  Q13406891: "fragwürdig",
  Q13406849: "diskreditiert",
  Q16219310: "ohne Anerkennung veröffentlicht",
  Q113456515: "unbenannt, ungültig",
  Q16441788: "hypothetisch",
};
function density(row) {
  // Nur Massendichten mit bekannter Einheit. Grenzen statt des Mittelwerts übernehmen.
  const scale =
    row.unit === "Q13147228" ? 1 : row.unit === "Q844211" ? 0.001 : 0;
  const min = Number(row.low ?? row.density) * scale;
  const max = Number(row.high ?? row.density) * scale;
  if (!(0.1 <= min && min <= max && max < 25)) return;
  const fmt = (n) => n.toLocaleString("de-DE", { maximumFractionDigits: 5 });
  return min === max ? fmt(min) : fmt(min) + "–" + fmt(max);
}

const articles = new Map();
for (let i = 0; ; i++) {
  const result = JSON.parse(
    await readFile(join(cache, "pages-" + i + ".json"), "utf8"),
  );
  for (const page of result.query.pages) {
    const revision = page.revisions?.[0];
    const id = page.pageprops?.wikibase_item;
    if (!id || !revision) continue;
    const text = revision.slots.main.content;
    const parts = text.split(/\{\{Infobox Mineral\s*\n/iu);
    if (parts.length !== 2) continue;
    const fields = {};
    for (const match of parts[1].matchAll(
      /^\|[ \t]*([\wäöü-]+)[ \t]*=(.*)$/gmu,
    )) {
      const value = match[2]
        .replace(/<ref\b[^>]*\/>|<ref\b[^>]*>.*?<\/ref>/gi, "")
        .replace(/\[\[(?:[^\]|]+\|)?([^\]|]+)\]\]/g, "$1")
        .replace(/&nbsp;/g, " ")
        .replace(/<br\s*\/?>/gi, " ")
        .replace(/\s+/gu, " ")
        .trim();
      fields[match[1]] = value;
    }
    // Nur kurze Fachangaben, keine Anmerkungen, Verweise oder mehrzeiligen Listen.
    const optical = {};
    for (const [key, field] of Object.entries({
      color: "Farbe",
      streak: "Strichfarbe",
      lustre: "Glanz",
      transparency: "Transparenz",
    })) {
      const value = fields[field];
      if (
        value &&
        value.length <= 80 &&
        /^[\p{L} ,()–-]+$/u.test(value) &&
        !/^(?:nicht|unbekannt|siehe|keine Angabe)|(?:,|und|bis|-)$/iu.test(
          value,
        )
      ) {
        optical[key] = value;
      }
    }
    const axes = ["a", "b", "c", "alpha", "beta", "gamma"].flatMap(
      (key, index) => {
        const val = fields["Gitterparameter_" + key];
        return /^\d{1,3}(?:,\d{1,6})?°?$/.test(val ?? "") &&
          parseFloat(val.replace(",", ".")) > 0
          ? [
              "abcαβγ"[index] +
                " = " +
                val.replace("°", "") +
                (index < 3 ? " Å" : "°"),
            ]
          : [];
      },
    );
    if (axes.length && axes[0].startsWith("a "))
      optical.cell = axes.join(" · ");
    if (/^\d{1,3}$/.test(fields.Formeleinheiten))
      optical.z = fields.Formeleinheiten;
    if (Object.keys(optical).length)
      articles.set(id, { ...optical, revision: revision.revid });
  }
  if (!result.continue) break;
}
function spaceGroup(row) {
  if (row.n && /^\d{1,3}$/.test(row.n) && +row.n >= 1 && +row.n <= 230)
    return "Nr. " + row.n;
  const label = vocabulary.get(row.group);
  return label?.match(
    /^(?:space group|Raumgruppe) ([PABCIFR][-A-Za-z0-9₁₂₃₄₅₆/]+)$/u,
  )?.[1];
}
const groups = Map.groupBy(metadata, (row) => row.item);
const densityRows = Map.groupBy(densities, (row) => row.item);
const entries = {};
for (const { id } of minerals.entries) {
  const rows = groups.get(id) ?? [];
  const values = (items) =>
    Array.from(new Set(items.filter(Boolean))).sort((a, b) =>
      a.localeCompare(b, "de", { numeric: true }),
    );
  const unique = (items) => {
    const found = values(items);
    return found.length === 1 ? found[0] : undefined;
  };
  const entry = {
    // Leerstellenzeichen wie in IMA-CNMNC Newsletter 71 (Nbix-□).
    symbol: unique(rows.map((r) => r.symbol?.replace(/-\[\]$/, "-□"))),
    imaNumber: unique(rows.map((r) => r.code?.replace(/^IMA/, ""))),
    imaStatus: values(rows.map((r) => status[r.ima])).join(", ") || undefined,
    point: unique(rows.map((r) => vocabulary.get(r.point)?.toLowerCase())),
    spaceGroup: values(rows.map(spaceGroup)).join(" / ") || undefined,
    density: unique((densityRows.get(id) ?? []).map(density)),
    ...articles.get(id),
  };
  if (Object.values(entry).some(Boolean)) entries[id] = entry;
}
if (
  Object.keys(entries).length < 5500 ||
  articles.size < 1200 ||
  entries.Q50769?.spaceGroup !== "Nr. 205"
)
  throw Error("Datenabzug unvollständig");
const date = new Date().toISOString().slice(0, 10);
const lines = Object.entries(entries).map(
  ([id, row]) => JSON.stringify(id) + ":" + JSON.stringify(row),
);
await writeFile(
  new URL("../src/properties.json", import.meta.url),
  `{"date":"${date}","entries":{\n${lines.join(",\n")}\n}}\n`,
);
console.log(lines.length, "Minerale", articles.size, "Infoboxen");
