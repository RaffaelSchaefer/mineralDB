export type Mineral = {
  id: string;
  name: string;
  english?: string;
  formula?: string;
  system?: string;
  mohs?: string;
  aliases: string[];
};

function clean(name: string) {
  return name
    .normalize("NFC")
    .trim()
    .replace(/\s*[-‐‑‒–—−]\s*/gu, "-")
    .replace(/\s+/gu, " ");
}

// Historische Schreibweisen. Bei Gruppen und Reihen nie auf eine einzelne
// Art schließen (z. B. „Stilbit“ ist nicht automatisch „Stilbit-Ca“).
const variants = new Map([
  ["akantit", "Akanthit"],
  ["allanit-ce", "Allanit-(Ce)"],
  ["arvfedsonit", "Arfvedsonit"],
  ["barium-pharmakosiderit", "Bariopharmakosiderit"],
  ["bariumpharmakosiderit", "Bariopharmakosiderit"],
  ["britolith-(ce)", "Britholith-(Ce)"],
  ["carollit", "Carrollit"],
  ["christobalit", "Cristobalit"],
  ["colemannit", "Colemanit"],
  ["conellit", "Connellit"],
  ["diaspoor", "Diaspor"],
  ["epidydimit", "Epididymit"],
  ["jeremeyewit", "Jeremejewit"],
  ["katapleit", "Katapleiit"],
  ["kryzhanowskit", "Kryzhanovskit"],
  ["lavenit", "Låvenit"],
  ["levyn", "Lévynreihe"],
  ["manganneptunit", "Manganoneptunit"],
  ["manganotantalit", "Tantalit-(Mn)"],
  ["metaautunit", "Meta-Autunit"],
  ["muskowit", "Muskovit"],
  ["narsasukit", "Narsarsukit"],
  ["nasarsukit", "Narsarsukit"],
  ["phoenikochroit", "Phönikochroit"],
  ["schuhmacherit", "Schumacherit"],
  ["steinsalz", "Halit"],
  ["stilbit", "Stilbitgruppe"],
  ["synchisit-(ce)", "Synchysit-(Ce)"],
  ["synchisit-(y)", "Synchysit-(Y)"],
  ["thomsonit-(ca)", "Thomsonit-Ca"],
  ["tyrolit", "Tirolit"],
  ["vesigneit", "Vésigniéit"],
  ["wilhendersonit", "Willhendersonit"],
  ["zalesiit", "Zálesíit"],
  ["zeemannit", "Zemannit"],
  ["zinckenit", "Zinkenit"],
]);

export function mineralNameKey(name: string) {
  return clean(name).toLowerCase();
}

// Auch eine Art ohne hinterlegte Eigenschaften hat eine eindeutige Identität.
export function mineralCandidates(entries: Mineral[]) {
  const names = new Map<string, Mineral>();
  const aliases = new Map<string, Mineral[]>();
  for (const entry of entries) {
    const key = mineralNameKey(entry.name);
    names.set(key, entry);
    if (key.endsWith(", gediegen")) {
      const element = key.split(",")[0];
      if (!names.has(element)) names.set(element, entry);
    }
    const labels = [...entry.aliases];
    if (entry.english) {
      labels.push(entry.english);
      if (key.endsWith(", gediegen"))
        labels.push(entry.english.replace(/^native | \(native\)$/iu, ""));
    }
    for (const alias of labels) {
      const alt = mineralNameKey(alias);
      const matches = aliases.get(alt);
      if (!matches) aliases.set(alt, [entry]);
      else if (!matches.includes(entry)) matches.push(entry);
    }
  }
  for (const [variant, name] of variants) {
    const entry = names.get(name.toLowerCase());
    if (entry && !names.has(variant)) names.set(variant, entry);
  }
  return (key: string): readonly Mineral[] => {
    const exact = names.get(key);
    return exact ? [exact] : (aliases.get(key) ?? []);
  };
}

export function mineralLookup(
  entries: Mineral[],
  hasDetails?: (id: string) => boolean,
) {
  const candidates = mineralCandidates(entries);
  return (name: string): Mineral | undefined => {
    const matches = candidates(mineralNameKey(name));
    if (matches.length !== 1) return;
    const entry = matches[0];
    if (
      entry &&
      (entry.formula || entry.system || entry.mohs || hasDetails?.(entry.id))
    )
      return entry;
    return undefined;
  };
}

// Nur einen einzelnen Namen übergeben. Weder Paragenese noch freie
// Beschreibung oder Ortsangaben gehören in die URL.
export function mineralAtlasUrl(value: string) {
  const name = clean(value).replace(/, gediegen$/iu, "");
  if (
    name.length > 80 ||
    !/^\p{L}{3,}(?:-[\p{L}\d]+)*(?:-\([\p{L}\d+]+\))?$/u.test(name) ||
    /^(div|diverse|unbekannt|unbestimmt|ohne|unbek|verschiedene)$/iu.test(name)
  )
    return;
  // Die Schreibung chemischer Kürzel in Zusätzen wie „-(Ce)“ beibehalten.
  const title = name.replace(
    /^\p{L}+/u,
    (stem) => stem[0].toUpperCase() + stem.slice(1).toLowerCase(),
  );
  return (
    "https://www.mineralienatlas.de/lexikon/index.php/MineralData?mineral=" +
    encodeURIComponent(title)
  );
}
