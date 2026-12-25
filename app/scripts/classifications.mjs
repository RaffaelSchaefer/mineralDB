// Einmalige Datenpflege. Die Anwendung liest nur den fertigen JSON-Auszug.
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { setTimeout as wait } from "node:timers/promises";
import { format } from "oxfmt";
import catalog from "../src/minerals.json" with { type: "json" };

const cache = process.argv[2];
if (cache) await mkdir(cache, { recursive: true });

async function request(name, params, sparql = false) {
  const file = cache && join(cache, name + ".json");
  if (file) {
    try {
      return JSON.parse(await readFile(file, "utf8"));
    } catch (error) {
      if (error.code !== "ENOENT") throw error;
    }
  }
  const url = new URL(
    sparql
      ? "https://query.wikidata.org/sparql"
      : "https://de.wikipedia.org/w/api.php",
  );
  url.search = new URLSearchParams(
    sparql
      ? params
      : {
          action: "query",
          format: "json",
          formatversion: 2,
          maxlag: 5,
          prop: "revisions",
          rvprop: "content|ids",
          rvslots: "main",
          ...params,
        },
  );
  const headers = {
    Accept: sparql ? "application/sparql-results+json" : "application/json",
    "User-Agent":
      "CrystalJourney/0.4 (https://github.com/RaffaelSchaefer/mineralDB)",
  };
  for (let attempt = 0; ; attempt++) {
    await wait(attempt ? 6000 * 2 ** (attempt - 1) : 1100);
    const r = await fetch(url, {
      headers,
      signal: AbortSignal.timeout(90_000),
    });
    if (!r.ok) {
      if (attempt < 4 && (r.status === 429 || r.status === 503)) {
        const retry = Number(r.headers.get("Retry-After"));
        if (retry > 0) await wait(retry * 1000);
        continue;
      }
      throw new Error(name + " HTTP " + r.status);
    }
    const result = await r.json();
    if (result.error?.code === "maxlag" && attempt < 4) continue;
    if (result.error || result.warnings)
      throw new Error(JSON.stringify(result.error ?? result.warnings));
    if (file) await writeFile(file, JSON.stringify(result));
    return result;
  }
}

const wikidata = await request(
  "wiki",
  {
    query:
      "SELECT ?item ?strunz ?dana WHERE { { ?item wdt:P712 ?strunz } UNION { ?item wdt:P714 ?dana } }",
  },
  true,
);
const species = await request(
  "species",
  {
    query: "SELECT DISTINCT ?item WHERE { ?item wdt:P31 wd:Q12089225 }",
  },
  true,
);
const qid = (row) => row.item.value.split("/").at(-1);
const kinds = new Set(species.results.bindings.map(qid));
const records = new Map(
  catalog.entries.map(({ id }) => [
    id,
    {
      lapis: new Set(),
      lapisGroup: new Set(),
      strunz: new Set(),
      dana: new Set(),
    },
  ]),
);
const revisions = { lists: {}, articles: {} };
const patterns = {
  lapis: /^[IVX]+\/[A-Z]\.\d{2}-\d{3}$/,
  lapisGroup: /^[IVX]+\/[A-Z]\.\d{2}$/,
  strunz: /^(?:[1-9]|10)\.[A-Z]{2}\.\d{2}[a-z]?$/,
  dana: /^\d{2}[a-z]?(?:\.\d{2}[a-z]?){3}$/,
};
function add(id, field, value, revision) {
  if (!records.has(id) || !value) return;
  if (field === "dana")
    value = value.replace(/\b(\d)(?=[a-z]?(?:\.|$))/gu, "0$1");
  if (!patterns[field].test(value)) return;
  records.get(id)[field].add(value);
  if (revision) revisions.articles[id] = revision;
}
for (const row of wikidata.results.bindings) {
  add(qid(row), "strunz", row.strunz?.value);
  add(qid(row), "dana", row.dana?.value);
}

// Die Infoboxen gehören über die von MediaWiki gemeldete Q-ID zum Katalog.
// Nur allein stehende Nummern übernehmen, keine Bereiche oder Anmerkungen.
const fields = { Lapis: "lapis", Strunz_9: "strunz", Dana: "dana" };
let cursor;
let pages = 0;
do {
  const data = await request("pages-" + pages++, {
    generator: "embeddedin",
    geititle: "Vorlage:Infobox Mineral",
    geilimit: 50,
    geinamespace: 0,
    prop: "pageprops|revisions",
    ppprop: "wikibase_item",
    rvsection: 0,
    ...cursor,
  });
  for (const page of data.query.pages) {
    const id = page.pageprops?.wikibase_item;
    const rev = page.revisions[0];
    const text = rev.slots.main.content
      .replace(/<!--[\s\S]*?-->/gu, "")
      .replace(/<ref\b[^>]*\/>|<ref\b[^>]*>[\s\S]*?<\/ref>/giu, "");
    for (const [, field, value] of text.matchAll(
      /^\| *Kurzform_(Lapis|Strunz_9|Dana) *=([^\n]*)/gmu,
    ))
      add(id, fields[field], value.trim(), rev.revid);
  }
  cursor = data.continue;
} while (cursor);

// In den Übersichten nur unmittelbare, eindeutige Verweise auf Mineralarten
// übernehmen. Nie aus der Reihenfolge einer Gruppe eine laufende Nummer ableiten.
const names = new Map();
const native = [];
for (const { id, name } of catalog.entries) {
  if (!kinds.has(id)) continue;
  const key =
    name === "Tellurisches Eisen" ? "Eisen" : name.replace(/, gediegen$/u, "");
  if (key !== name) native.push(key === "Titan" ? "Titan (Element)" : key);
  names.set(key, names.has(key) ? null : id);
}
const resolve = (title) =>
  names.get(title.replace(/ \((?:Mineral|Element)\)$/u, ""));
const titles = {
  lapisGroup: "Lapis-Systematik",
  strunz: "Systematik der Minerale nach Strunz (9. Auflage)",
  dana: "Systematik der Minerale nach Dana",
};
const lists = await request("lists", {
  titles: Object.values(titles).join("|"),
});
for (const [field, title] of Object.entries(titles)) {
  const rev = lists.query.pages.find((p) => p.title === title).revisions[0];
  revisions.lists[field] = rev.revid;
  const text = rev.slots.main.content.replace(/<!--[\s\S]*?-->/gu, "");
  for (const [, code, list] of text.matchAll(/^\*+ ([^:\s]+): *(.*)$/gmu)) {
    if (!patterns[field].test(code)) continue;
    // Bei Dana steht genau eine Art am Anfang. Verweise in Klammerzusätzen
    // wie „Varietät von …“ oder „Gemisch aus …“ sind keine Zuordnungen.
    for (const match of list.matchAll(/\[\[([^#\]|]+)[^\]]*\]\]/gu)) {
      const prefix = list.slice(0, match.index);
      if (field === "dana" ? prefix : !/(?:^|[:,]'{0,2})\s*$/u.test(prefix))
        continue;
      const outside = prefix.replace(/\[\[[^\]]*\]\]/gu, "");
      if (outside.lastIndexOf("(") > outside.lastIndexOf(")")) continue;
      add(resolve(match[1]), field, code);
    }
  }
}

// Gediegene Elemente stehen unter den Artikeln der chemischen Elemente,
// also meist außerhalb der Mineral-Infoboxen. Nur explizite Lapis-Angaben.
const elements = await request("native", { titles: native.join("|") });
for (const page of elements.query.pages) {
  const rev = page.revisions[0];
  for (const [, group, serial] of rev.slots.main.content.matchAll(
    /Lapis-(?:Systematik|Mineralienverzeichnis)[^\n]{0,300}?System- und Mineral(?:nummer|-Nr\.) ''(I\/[A-Z]\.\d{2})-(\d{2,3})''/gu,
  ))
    add(
      resolve(page.title),
      "lapis",
      group + "-" + serial.padStart(3, "0"),
      rev.revid,
    );
}

const unique = (values) => (values.size === 1 ? [...values][0] : undefined);
const entries = {};
for (const [id, values] of records) {
  const lapis = unique(values.lapis);
  const lapisGroup = values.lapis.size ? undefined : unique(values.lapisGroup);
  const strunz = unique(values.strunz);
  const dana = unique(values.dana);
  if (lapis || lapisGroup || strunz || dana)
    entries[id] = { lapis, lapisGroup, strunz, dana };
}
const counts = Object.keys(patterns).map(
  (field) => Object.values(entries).filter((row) => row[field]).length,
);
if (counts.some((n, i) => n < [1600, 2500, 4000, 3000][i]))
  throw new Error(
    "Unvollständige Quellen. Der bisherige Datenstand bleibt erhalten.",
  );
const date = new Date().toISOString().slice(0, 10);
async function save(path, data) {
  const { code, errors } = await format(path, JSON.stringify(data), {
    printWidth: 80,
  });
  if (errors.length) throw new Error(errors[0].message);
  await writeFile(new URL(path, import.meta.url), code);
}
await save("classifications.revisions.json", revisions);
await save("../src/classifications.json", { date, entries });
console.log(
  Object.keys(entries).length,
  "Einträge.",
  Object.keys(patterns),
  counts,
);
