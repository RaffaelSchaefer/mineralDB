import { catalogue } from "./catalogue.ts";
import classifications from "./classifications.json" with { type: "json" };
import { mineralCandidates, mineralNameKey, type Mineral } from "./minerals.ts";
import type { fieldGroups } from "./factFields.ts";

export type EditableFact = (typeof fieldGroups)[0 | 1][1][number];
export type MineralValues = Partial<Record<EditableFact, string>>;
export type MineralEdit = {
  name: string;
  values: MineralValues;
  note: string;
};
export type MineralEdits = Record<string, MineralEdit>;

export const classificationsDate = classifications.date;

type Classification = Pick<MineralValues, "lapis" | "strunz" | "dana"> & {
  lapisGroup?: string;
};
const codes: Record<string, Classification> = classifications.entries;
const candidates = mineralCandidates(catalogue);
const byId = new Map(catalogue.map((entry) => [entry.id, entry]));

// Eine später hinzugekommene Art darf eine eigene Bezeichnung weder umhängen
// noch deren Angaben über Synonyme auf andere Stufen übertragen.
function identity(name: string, edits: MineralEdits) {
  const normalized = mineralNameKey(name);
  const local = "name:" + normalized;
  const matches = candidates(normalized);
  const key = !edits[local] && matches.length === 1 ? matches[0].id : local;
  return { key, matches };
}

export function resolveMineral(
  name: string,
  edits: MineralEdits = {},
  savedKey?: string,
) {
  const { key: resolved, matches } = identity(name, edits);
  // Die Änderungsübersicht muss auch nach Umbenennen oder Wegfall einer Art
  // weiterhin genau den ursprünglichen Eintrag öffnen können.
  const key = savedKey ?? resolved;
  const entry = byId.get(key);
  const edit: MineralEdit | undefined = edits[key];
  const code = entry && codes[entry.id];
  const base: MineralValues = {
    formula: entry?.formula,
    system: entry?.system,
    mohs: entry?.mohs,
    lapis: code?.lapis ?? code?.lapisGroup,
    strunz: code?.strunz,
    dana: code?.dana,
  };
  return {
    key,
    entry,
    edit,
    code,
    base,
    name: entry?.name ?? edit?.name ?? name.trim(),
    matches: key.startsWith("name:") ? matches : [],
    values: { ...base, ...edit?.values },
    lapisGroup: !!code?.lapisGroup && !edit?.values.lapis,
  };
}

export function affectedMinerals(
  minerals: [string, number][],
  edits: MineralEdits,
  key: string,
  fromKey?: string,
) {
  const names: string[] = [];
  let count = 0;
  for (const [name, n] of minerals) {
    const target = identity(name, edits).key;
    if (target === key || target === fromKey) {
      count += n;
      names.push(name);
    }
  }
  return { count, names };
}

export function catalogueName(entry: Mineral, english: boolean) {
  return english && entry.english
    ? entry.english.replace(/^[a-z]/, (c) => c.toUpperCase())
    : entry.name;
}
