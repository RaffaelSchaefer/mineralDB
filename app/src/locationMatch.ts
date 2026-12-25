import countryCodes from "./gazetteer/countries.json" with { type: "json" };
import labels from "./mapLabels.json" with { type: "json" };

// Compact shape of each record in the local reference files. M denotes a
// mining site. Other classes and feature codes follow GeoNames.
export type Reference = [
  id: string,
  name: string,
  cc: string,
  lat: number,
  lon: number,
  feature: string,
  code: string,
  region: string,
  district: string,
  aliases: string[],
];

export type Candidate = {
  name: string;
  lat: number;
  lon: number;
  source: string;
  type: ReturnType<typeof label>;
};

export type Match = {
  kind: "mine" | "locality" | "review" | "nearby";
  point: Candidate;
  // Keep the worker result usable across language changes without a new scan.
  note: string;
  noteEn: string;
  alternative?: Candidate;
};

type Site = {
  id: string;
  name: string;
  key: string;
  cc: string;
  lat: number;
  lon: number;
  feature: string;
  code: string;
  region: string;
  district: string;
};

function words(name: string) {
  return name
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replaceAll("ß", "ss")
    .replaceAll("ø", "o")
    .replaceAll("ł", "l")
    .replaceAll("ı", "i")
    .replaceAll("æ", "ae")
    .replaceAll("œ", "oe")
    .replaceAll("đ", "d")
    .replace(/[^\p{L}\d]+/gu, " ")
    .trim();
}

function compact(text: string) {
  return text.replaceAll(" ", "");
}

// Keep country matching identical on WebView2 and WebKit. Their regional
// display names and aliases for older ISO codes can differ.
const countries = new Map(
  Object.entries(countryCodes).map(([name, code]) => [words(name), code]),
);
function names(row: (string | number)[]) {
  return row.filter((v) => typeof v === "string").map(words);
}
for (const row of labels.countries) {
  const keys = names(row);
  const cc = keys.map((k) => countries.get(k)).find(Boolean);
  if (cc) for (const alias of keys) countries.set(alias, cc);
}
const regions = new Map<string, string>();
function addRegion(country: string, row: (string | number)[]) {
  const cc = countries.get(words(country));
  if (cc) for (const alias of names(row)) regions.set(alias, cc);
}
for (const [country, rows] of Object.entries(labels.states))
  for (const row of rows) addRegion(country, row);
for (const [country, ...aliases] of labels.regions)
  addRegion(String(country), aliases);

function countryOf(parts: string[]) {
  const keys = parts.map(words).reverse();
  const last = keys[0]?.replace(/ (?:19|20)\d\d$/, "") ?? "";
  const tail = last.split(" ").at(-1) ?? "";
  return (
    countries.get(last) ??
    regions.get(last) ??
    (tail.length > 3 && tail !== "island" ? countries.get(tail) : undefined) ??
    keys.map((k) => regions.get(k)).find(Boolean) ??
    keys.map((k) => countries.get(k)).find(Boolean)
  );
}

const generic = new Set(
  "unbekannt ohneangabe synthetisch privat mine grube kiesgrube steinbruch mines bergbau nord sud ost west minearea steinbruche schacht fundort oldmine silvermine goldmine quarry zincmine mineralien diverse museum gruben bergwerk weltweit unbekannterfundort unknown ausland synthese manmade ndet ehemaligersteinbruch ehemsteinbruch tongrube".split(
    " ",
  ),
);
const mine =
  /(?:(?:mineralien|buntmetall|schau|erz|silber|kupfer|blei|zink|kohle|gold|eisen|zinn|flussspat|stein|kalkstein|basalt|granit|schiefer|sandstein|kalk|edelstein|marmor)?(?:grube|bergwerk|mine|steinbruch|tagebau|bruch|zeche|schacht|stollen)|steinbruche|gruben|bergbau|minerales|mines|miniera|miniere|minas|mina|cava|cave di|carriere|quarries|quarry|open pit|colliery|shaft|pit|doly|dul|lom|kobbergruve|gruve|gruva|kopalnia|rudnik|rudniky|saxum|mijn)/
    .source;
const minePrefix = new RegExp(
  "^" + mine + "(?: (?:de|du|des|del|della|di|da|the|of|la))? ",
);
const mineSuffix = new RegExp(" " + mine + "$");
function mining(text: string) {
  return (
    minePrefix.test(text) ||
    mineSuffix.test(text) ||
    /grube|bergwerk|steinbruch|tagebau|schacht|stollen|bergbau|halde|zeche|schurf|[a-z]mine$|[a-z]bruch$|mijnen|mineralien|\b(?:mine|cava|cave|mines|pit|adit|minas|shaft|quarry|quarries|miniera|mina|gruva|dul|lom|zeche|carriere|stolln|gruve|kopalnia|rudnik)\b/.test(
      text,
    )
  );
}

function core(text: string) {
  return compact(text.replace(minePrefix, "").replace(mineSuffix, ""));
}

// Collection dates are often appended to a site. Keep shaft numbers intact.
function withoutDate(value: string) {
  if (/\b(?:schacht|stollen|shaft|adit|nr\.?)\s*\d+$/i.test(value))
    return value;
  const name = value
    .replace(
      /[ (/](?:(?:[0-3]?\d[./´ -]+)?[01]?\d[.´’'/ -]+)?(?:19|20)\d{2}(?: ?[-–/] ?\d{2,4})?\.? ?\)?$/,
      "",
    )
    .trim();
  if (!mining(words(name))) return name;
  return name
    .replace(
      /[ (](?:0?[1-9]|1[012]) ?[´’'~\x60/] ?(?:[5-9]\d|[0-2]\d) ?\)?\.?$/,
      "",
    )
    .replace(/([a-z])(?:19[5-9]\d|20[012]\d)$/i, "$1")
    .trim()
    .replace(/ (?:Ausbeute|Fundjahr|Funde von|Fund vom|Fund)$/i, "");
}

// A bracketed locality can be optional, a shaft or a working number cannot.
// Apply this on both sides so that e.g. shafts 7 and 8 never share a stem.
function hasWorkingQualifier(name: string) {
  return /\([^()]*(?:\d|\b(?:schacht|stollen|shaft|adit|[ivxlcdm]+)\b)[^()]*\)/i.test(
    name,
  );
}

function variants(name: string) {
  const text = words(name);
  const keys = new Set([compact(text)]);
  if (name.includes("(") && !hasWorkingQualifier(name))
    keys.add(compact(words(name.replace(/\([^()]*\)/g, " "))));
  if (/^(?:mt|mount|mont|monte) /.test(text))
    for (const v of ["mt", "mount", "mont", "monte"])
      keys.add(compact(text.replace(/^[a-z]+/, v)));
  if (/\b(?:sankt|san|saint|st)\b/.test(text))
    for (const v of ["sankt", "san", "saint", "st"])
      keys.add(compact(text.replace(/\b(?:sankt|san|saint|st)\b/g, v)));
  return keys;
}

function usable(key: string) {
  return key.length >= 3 && !generic.has(key) && !/^\d+$/.test(key);
}

// Full names and stems use separate indexes. A stem can only match another
// mining name, never a settlement whose name happens to be the same.
function buildIndex(refs: Reference[]) {
  const full = new Map<string, Site[]>();
  const stems = new Map<string, Site[]>();
  function add(index: Map<string, Site[]>, key: string, row: Site) {
    if (!usable(key)) return;
    const entries = index.get(key);
    if (!entries) index.set(key, [row]);
    else if (entries.at(-1) !== row) entries.push(row);
  }
  for (const [
    id,
    name,
    cc,
    lat,
    lon,
    feature,
    code,
    region,
    district,
    aliases,
  ] of refs) {
    if (
      !cc ||
      !name ||
      !/^(?:Q|(?:node|way|relation)\/)?[1-9]\d{0,18}$/.test(id) ||
      !Number.isFinite(lat) ||
      !Number.isFinite(lon) ||
      !(Math.abs(lat) <= 90 && Math.abs(lon) <= 180)
    )
      continue;
    const main = words(name);
    const row = {
      id,
      name,
      cc,
      lat,
      lon,
      feature,
      code,
      region,
      district,
      key: compact(main),
    };
    for (const alias of [name, ...aliases]) {
      const key = alias === name ? main : words(alias);
      add(full, compact(key), row);
      if (feature === "M") {
        add(stems, core(key), row);
        if (alias.endsWith(")") && !hasWorkingQualifier(alias)) {
          const base = words(alias.replace(/ \([^()]*\)$/, ""));
          add(full, compact(base), row);
          add(stems, core(base), row);
        }
      }
    }
  }
  // Quality 4/5: full alias/name. 2/3: spelling variant. 1: mine stem only.
  return function lookup(
    value: string,
    cc: string | undefined,
    mode: "mine" | "name" | "context",
  ) {
    const results = new Map<Site, number>();
    const keys = variants(value);
    if (mode === "context") {
      const base = value.replace(
        /^(?:Bezirk|Departement|Departamento|Kanton|Prov(inz)?\.?|Region|Landkreis|Kreis|County|Distrito|District|Municipio) | (?:District|Co\.?|County|Provinz|Prov\.?|Kreis|Region|Bezirk|Okres|Oblast|Area|Province|Prefecture|Municipality|Department|Municipio|Distrikt|Bundesstaat|Departamento|Estado)$/gi,
        "",
      );
      if (base !== value) for (const k of variants(base)) keys.add(k);
    }
    let weight = 4;
    for (const k of keys) {
      for (const row of full.get(k) ?? [])
        if ((!cc || row.cc === cc) && !results.has(row))
          results.set(row, weight + Number(row.key === k));
      weight = 2;
    }
    if (mode === "mine")
      for (const row of stems.get(core(words(value))) ?? [])
        if ((!cc || row.cc === cc) && !results.has(row)) results.set(row, 1);
    return [...results].map(([row, quality]) => ({ row, quality }));
  };
}

// Approximate distance in km, wrapping across the date line. Only local
// distances enter the ranking.
function km(a: Site, b: Site) {
  const lng = ((a.lon - b.lon + 540) % 360) - 180;
  return (
    111.195 *
    Math.hypot(a.lat - b.lat, lng * Math.cos(((a.lat + b.lat) * Math.PI) / 360))
  );
}

type Hit = { row: Site; quality: number };
type Context = { name: string; sites: Site[]; options: Hit[] }[];
function evidence(row: Site, context: Context) {
  const clues: { name: string; strength: number }[] = [];
  const conflicts: string[] = [];
  for (const { name, sites } of context) {
    const others = sites.filter(
      (s) => s.id !== row.id && s.cc === row.cc && s.key !== row.key,
    );
    if (!others.length) continue;
    // Provinces can be very large. Only compare their administrative codes.
    const provinces = others.filter((s) => s.code === "ADM1");
    if (provinces.length) {
      if (row.region && row.region !== "00") {
        if (provinces.some((s) => s.region === row.region))
          clues.push({ name, strength: 1 });
        else if (!others.some((s) => s.feature === "P" && km(row, s) < 20))
          conflicts.push(name);
      }
      continue;
    }
    const nearby = others.filter(
      (s) => !["ADM2", "AREA", "RGN"].includes(s.code),
    );
    if (nearby.length && nearby.length <= 20) {
      const d = Math.min(...nearby.map((s) => km(row, s)));
      if (d <= 35) clues.push({ name, strength: d < 12 ? 3 : 2 });
      else if (
        d > 110 &&
        nearby.length === 1 &&
        nearby[0].feature === "P" &&
        nearby[0].key === compact(words(name))
      )
        conflicts.push(name);
    }
    if (
      others.some(
        (s) =>
          s.code === "ADM2" &&
          ((s.district &&
            s.region === row.region &&
            s.district === row.district) ||
            km(row, s) < 25),
      )
    )
      clues.push({ name, strength: 1 });
  }
  clues.sort((a, b) => b.strength - a.strength);
  return { clues, conflicts, strength: clues[0]?.strength ?? 0 };
}

function provider(row: Site) {
  return row.id.startsWith("Q") ? 3 : row.id.includes("/") ? 2 : 1;
}
function label(row: Site) {
  if (row.feature === "M") return "Abbaustelle";
  if (row.feature === "P") return "Siedlung";
  if (row.code === "LCTY") return "Ortslage";
  if (row.code === "GLCR") return "Gletscher";
  if (["MT", "PK", "HLL", "VLC"].includes(row.code)) return "Berg oder Hügel";
  if (row.feature === "S") return "Einzelobjekt";
  return "Gelände";
}
function point(row: Site): Candidate {
  const url =
    provider(row) === 3
      ? "https://www.wikidata.org/wiki/"
      : provider(row) === 2
        ? "https://www.openstreetmap.org/"
        : "https://www.geonames.org/";
  return {
    name: row.name,
    lat: row.lat,
    lon: row.lon,
    type: label(row),
    source: url + row.id,
  };
}

const features = new Set(
  "LCTY MT PK GLCR ISL HLL PASS CAVE CRTR VLC SPNG SPNS LK BLDR CLF DAM HUT TNL ROCK RK RKS".split(
    " ",
  ),
);
function local(row: Site) {
  return row.feature === "M" || row.feature === "P" || features.has(row.code);
}

function nearbyPlace(context: Context): Match | undefined {
  for (const [i, { name, options }] of context.entries()) {
    const key = words(name);
    if (
      compact(key).length < 4 ||
      countries.has(key) ||
      regions.has(key) ||
      /\b(kanton|county|co|oblast|distrikt|district|provinz|kreis|bundesstaat|region|staat|regione|gebirge|landkreis|prefecture|bezirk|prov|okres|province|municipio|departement|bergland)\b/.test(
        key,
      )
    )
      continue;
    if (options.some((h) => h.row.code === "ADM1")) continue;
    const sites = options
      .filter((h) => local(h.row) && h.quality >= 4)
      .sort(
        (a, b) =>
          b.quality - a.quality ||
          Number(b.row.feature === "P") - Number(a.row.feature === "P"),
      );
    const row = sites[0]?.row;
    if (
      !row ||
      sites.some((h) => km(h.row, row) > 2) ||
      evidence(row, context.slice(i + 1)).conflicts.length
    )
      continue;
    return {
      kind: "nearby",
      point: point(row),
      note: "Nur die Umgebung von „" + name + "“ ist bekannt.",
      noteEn: `Only the area around “${name}” is known.`,
    };
  }
}

function rank(possible: Hit[], context: Context) {
  const ranked = possible.map(({ row, quality }) => ({
    row,
    quality,
    ...evidence(row, context),
    supported: possible.some(
      (h) =>
        provider(h.row) !== provider(row) &&
        h.row.feature === row.feature &&
        h.row.cc === row.cc &&
        km(row, h.row) < 1.5,
    ),
  }));
  // Geography before spelling. Source preference only breaks ties.
  ranked.sort(
    (a, b) =>
      Number(!!a.conflicts.length) - Number(!!b.conflicts.length) ||
      b.strength - a.strength ||
      b.clues.length - a.clues.length ||
      Number(b.quality >= 4) - Number(a.quality >= 4) ||
      Number(b.supported) - Number(a.supported) ||
      b.quality - a.quality ||
      provider(b.row) - provider(a.row),
  );
  return ranked;
}

type PlaceName = { name: string; country: string };
export function createMatcher(refs: Reference[]) {
  const lookup = buildIndex(refs);
  return ({ name, country }: PlaceName): Match | undefined => {
    const parts = name
      .trim()
      .replace(/\s+/g, " ")
      .split(
        /[,;]| (?:bei der|bei|nahe|oberhalb|unterhalb|unweit|b\.|südlich von|nördlich von|in der Nähe von) /i,
      )
      .map((s) => s.trim())
      .filter((s) => words(s));
    if (!parts.length) return;
    const cc = country
      ? (countries.get(words(country)) ??
        (/^[A-Z]{2}$/.test(country) ? country : undefined))
      : countryOf(parts);
    if (country && !cc) return;
    const tail = words(parts[parts.length - 1]);
    if (
      cc &&
      countries.has(tail) &&
      countries.get(tail) !== cc &&
      regions.get(tail) !== cc
    )
      return;
    const target = withoutDate(parts[0]);
    const text = words(target);
    const key = compact(text);
    const isMine = mining(text);
    const context: Context = [];
    for (const part of parts.slice(1)) {
      if (cc && countries.get(words(part)) === cc) continue;
      const area =
        cc === "DE" && words(part) === "pfalz" ? "Rheinland-Pfalz" : part;
      const options = lookup(area, cc, "context");
      const sites = options
        .map((h) => h.row)
        .filter(
          (s) =>
            ["T", "A", "P", "L", "M"].includes(s.feature) || s.code === "GLCR",
        );
      context.push({ name: area, sites, options });
    }
    const fallback = () => (cc ? nearbyPlace(context) : undefined);
    if (!usable(key) || countries.has(text)) return fallback();
    const hits = lookup(target, cc, isMine ? "mine" : "name");
    const possible = hits.filter(
      ({ row }) =>
        local(row) &&
        (!isMine || row.feature === "M") &&
        !(regions.has(text) && row.feature === "P"),
    );
    if (!possible.length) return fallback();
    const ranked = rank(possible, context);
    const { row, quality, clues, conflicts, strength, supported } = ranked[0];
    if (conflicts.length && !clues.length) return fallback();
    const alternative = ranked.slice(1).find((other) => {
      if (other.conflicts.length) return false;
      const sameKind = row.feature === other.row.feature;
      if (sameKind && row.cc === other.row.cc && km(row, other.row) < 1.5)
        return false;
      if (
        !isMine &&
        !sameKind &&
        (row.feature === "M" || other.row.feature === "M")
      )
        return true;
      if (quality >= 4 && other.quality < 4 && sameKind && strength >= 2)
        return false;
      return other.strength >= Math.min(strength, 2);
    });
    const review = (note: string, noteEn: string): Match => ({
      kind: "review",
      point: point(row),
      note,
      noteEn,
      ...(alternative && { alternative: point(alternative.row) }),
    });
    if (conflicts.length)
      return review(
        "Abweichende Gebietsangabe für " + conflicts.join(", "),
        "Conflicting area information for " + conflicts.join(", "),
      );
    if (!cc)
      return review("Land nicht eindeutig bestimmbar", "Country unclear");
    if (alternative)
      return review("Mehrere mögliche Fundorte", "Several possible localities");
    if (!isMine && row.feature === "M")
      return review(
        "Name ohne Hinweis auf Bergbau",
        "The name does not indicate a mining site",
      );
    if (!strength && !(supported && isMine && quality >= 4))
      return review(
        "Nur Name und Land stimmen überein",
        "Only the name and country match",
      );
    if (
      quality === 1 &&
      (core(text).length < 4 || (strength < 2 && !supported))
    )
      return review("Ähnlicher Grubenname", "Similar mine name");
    if (key.length < 4 || !usable(row.key))
      return review("Kurzer oder allgemeiner Name", "Short or generic name");
    if (quality < 4 && target.includes("("))
      return review(
        "Ortszusatz in Klammern prüfen",
        "Check the locality details in parentheses",
      );
    const area = [...new Set(clues.map((c) => c.name))].slice(0, 2).join(", ");
    if (isMine) {
      const reason = quality >= 4 ? "Name der Abbaustelle" : "Namenskern";
      return {
        kind: "mine",
        point: point(row),
        note: reason + " und " + (area || "zweite Quelle"),
        noteEn:
          (quality >= 4 ? "Mining site name" : "Part of the name") +
          " and " +
          (area || "a second source"),
      };
    }
    if (
      quality < 5 &&
      strength < 2 &&
      !text.split(" ").some((t) => t.length >= 5 && row.key.includes(t))
    )
      return review(
        "Abweichender Ortsname, nur Region bestätigt",
        "Different place name, only the region matches",
      );
    if (regions.has(text) || hits.some((h) => h.row.code === "ADM1"))
      return review(
        "Auch als Region gebräuchlich",
        "Also used as a region name",
      );
    return {
      kind: "locality",
      point: point(row),
      note: "Name und " + area,
      noteEn: "Name and " + area,
    };
  };
}
