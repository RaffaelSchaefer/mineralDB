import assert from "node:assert/strict";
import test from "node:test";
import data from "../src/minerals.json" with { type: "json" };
import { mineralAtlasUrl, mineralLookup } from "../src/minerals.ts";

const lookup = mineralLookup(data.entries);

test("the offline catalogue has unique mineral names, Wikidata IDs and valid German Mohs ranges", () => {
  assert.match(data.date, /^\d{4}-\d{2}-\d{2}$/);
  assert.ok(data.entries.length > 6000);
  const ids = new Set();
  const names = new Set();
  for (const { id, name, mohs } of data.entries) {
    assert.match(id, /^Q\d+$/);
    assert.ok(!ids.has(id), id);
    ids.add(id);
    const key = name.normalize("NFC").trim().toLowerCase();
    assert.ok(key && !names.has(key), name);
    names.add(key);
    if (mohs === undefined) continue;
    assert.match(mohs, /^\d+(,\d+)?(–\d+(,\d+)?)?$/);
    const [min, max = min] = mohs.replaceAll(",", ".").split("–").map(Number);
    assert.ok(1 <= min && min <= max && max <= 10, name);
  }
});

test("German names, variants and unambiguous synonyms resolve to the right mineral", () => {
  const quartz = lookup("  QUARZ  ");
  assert.equal(quartz.id, "Q43010");
  assert.equal(quartz.formula, "SiO₂");
  assert.equal(quartz.system, "trigonal");
  assert.equal(lookup("Ha\u0308matit").mohs, "5,5–6,5");
  assert.equal(lookup("Xenotim – (Y)").name, "Xenotim-(Y)");
  assert.equal(lookup("Kalkspat"), lookup("Calcit"));
  assert.equal(lookup("Muskowit").name, "Muskovit");
  assert.equal(lookup("Stilbit").name, "Stilbitgruppe");
  assert.equal(lookup("Silber").formula, "Ag");
  assert.equal(lookup("Silber, gediegen").mohs, "2,5–3");
  assert.equal(lookup("Gold").formula, "Au");
  assert.equal(lookup("Kupfer").formula, "Cu");
});

test("the reference minerals have the ten standard values of the Mohs scale", () => {
  const scale = [
    "Talk",
    "Gips",
    "Calcit",
    "Fluorit",
    "Apatit",
    "Orthoklas",
    "Quarz",
    "Topas",
    "Korund",
    "Diamant",
  ];
  scale.forEach((name, i) =>
    assert.equal(lookup(name).mohs, String(i + 1), name),
  );
  assert.notEqual(lookup("Talk").system, "hexagonal");
});

test("exact names win over aliases, ambiguous or incomplete entries never produce guesses", () => {
  assert.equal(lookup("Alabandin").formula, "MnS");
  assert.equal(lookup("Atlasspat"), undefined);
  assert.equal(lookup("Baryt").formula, "BaSO₄");
  assert.equal(lookup("Baryt").mohs, undefined);
  for (const value of [
    "",
    "Unbekannt",
    "Quar",
    "Quarz / Calcit",
    "Quarz auf Baryt",
  ])
    assert.equal(lookup(value), undefined);
  const partial = mineralLookup([
    { name: "A", aliases: ["B", "C"], formula: "Ag" },
    { name: "B", aliases: [] },
    { name: "D", aliases: ["C"], formula: "Au" },
  ]);
  assert.equal(partial("B"), undefined);
  assert.equal(partial("C"), undefined);
});

test("a name without its suffix never picks one of several species", () => {
  for (const name of [
    "Fluorapophyllit",
    "Samarskit",
    "Lepersonnit",
    "Gismondin",
    "Rinkit",
    "Shuiskit",
    "Svornostit",
  ])
    assert.equal(lookup(name), undefined, name);
  assert.equal(lookup("Fluorapophyllit-(K)").system, "tetragonal");
  assert.equal(lookup("Fluorapophyllit-(Na)").name, "Fluorapophyllit-(Na)");
  assert.equal(lookup("Apophyllit-(KF)").name, "Fluorapophyllit-(K)");
  assert.equal(lookup("Pezzottait").name, "Pezzottait-(Cs)");

  // Unabhängig vom Suffixmuster in minerals.mjs, damit ein neuer Datenabzug
  // auch bisher unbekannte Formen aufdeckt.
  const resolve = mineralLookup(data.entries, () => true);
  const names = data.entries.map(({ name }) => name.toLowerCase());
  for (const alias of data.entries.flatMap(({ aliases }) => aliases)) {
    const prefix = alias.toLowerCase() + "-";
    if (!resolve(alias)?.name.toLowerCase().startsWith(prefix)) continue;
    const species = names.filter((name) => name.startsWith(prefix));
    assert.equal(species.length, 1, `${alias}: ${species.join(", ")}`);
  }
});

test("mineral links carry one encoded mineral name and no other data", () => {
  const base =
    "https://www.mineralienatlas.de/lexikon/index.php/MineralData?mineral=";
  assert.equal(mineralAtlasUrl(" QUARZ "), base + "Quarz");
  assert.equal(mineralAtlasUrl("ha\u0308matit"), base + "H%C3%A4matit");
  assert.equal(mineralAtlasUrl("Silber, gediegen"), base + "Silber");
  assert.equal(mineralAtlasUrl("Monazit – (Ce)"), base + "Monazit-(Ce)");
  for (const invalid of [
    "",
    "UM",
    "div.",
    "Unbekannt",
    "unbestimmt",
    "Tetraedrit / Tennantit",
    "Quarz, Calcit",
    "Quarz (Notiz)",
    "Quarz\nOrt",
    "Quarz&name=Ort",
    "Quarz#Ort",
    "Quarz?ort",
    "https://example.org",
    "A".repeat(81),
  ])
    assert.equal(mineralAtlasUrl(invalid), undefined, invalid);
});
