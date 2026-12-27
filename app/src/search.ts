import { t } from "./i18n.ts";
import type { CustomField } from "./api";

const fieldLabels = {
  text: ["Volltext", "Full text"],
  mineral: ["Mineral", "Mineral"],
  companions: ["Paragenese", "Associated minerals"],
  form: ["Ausprägung", "Habit"],
  country: ["Land", "Country"],
  kind: ["Erwerbsart", "Acquisition type"],
  place: ["Fundort", "Locality"],
} as const;
export type CustomKey = `custom:${number}`;
export type SearchField = keyof typeof fieldLabels | CustomKey;
export const searchFields = Object.keys(
  fieldLabels,
) as (keyof typeof fieldLabels)[];

export function isCustom(field: string): field is CustomKey {
  return field.startsWith("custom:");
}
export function customKey(field: CustomField): CustomKey {
  return `custom:${field.id}`;
}
export function searchFieldLabel(
  field: SearchField,
  fields: CustomField[] = [],
) {
  if (isCustom(field))
    return (
      fields.find((f) => customKey(f) === field)?.name ??
      t("Eigenes Feld", "Custom field")
    );
  const [de, en] = fieldLabels[field];
  return t(de, en);
}

// Gespeicherte Filter und die Datenbank verwenden die deutschen Werte.
export const acquisitionKinds = ["Eigenfund", "Kauf", "Tausch"] as const;
export function acquisitionKind(value: string) {
  switch (value) {
    case "Eigenfund":
      return t("Eigenfund", "Self-collected");
    case "Kauf":
      return t("Kauf", "Purchase");
    case "Tausch":
      return t("Tausch", "Trade");
    default:
      return value;
  }
}

export type Rule = {
  field: SearchField;
  /** Der Feldtyp bestimmt, ob ein Wert als Teiltext, Zahl oder Datum gesucht wird. */
  customKind?: CustomField["kind"];
  /** Fundorte verwenden ihre ID als Text. Ein leerer Feldwert steht für „ohne Angabe“. */
  value: string;
  exclude: boolean;
};

export function isTextField(field: SearchField) {
  return field === "text" || field === "companions" || field === "form";
}

function ruleKey({ field, value }: Rule) {
  return (
    field +
    ":" +
    (isTextField(field) || isCustom(field) ? value.trim().toLowerCase() : value)
  );
}

/** Wie beim Hinzufügen per Klick gewinnt das zuletzt gesetzte Vorzeichen. */
export function mergeRules(current: Rule[], added: Rule[]): Rule[] {
  const rules = new Map<string, Rule>();
  for (const rule of [...current, ...added]) {
    const { field, value } = rule;
    if (field === "text" && !value.trim()) continue;
    const key = ruleKey(rule);
    // „Letzten Filter entfernen“ soll auch nach einer Änderung den letzten treffen.
    rules.delete(key);
    rules.set(key, rule);
  }
  return [...rules.values()];
}

/**
 * Bis zum ersten Vorzeichen sind Wörter eigenständige Suchbegriffe.
 * Ab dort bildet jeder Abschnitt bis zum nächsten Vorzeichen einen Wert.
 * Bis zum schließenden Anführungszeichen bleiben auch Vorzeichen Teil des Texts.
 */
export function parseSearch(input: string) {
  let active = { start: -1, words: [] as string[] };
  const parts = [active];
  let quoted = false;
  let word = "";
  function finishWord() {
    const token = word.trim();
    if (token) active.words.push(token);
    word = "";
  }
  for (let i = 0; i < input.length; i++) {
    const char = input[i];
    if (char === '"') {
      quoted = !quoted;
    } else if (!quoted && /\s/.test(char)) {
      finishWord();
    } else if (
      !quoted &&
      "+-−".includes(char) &&
      (i === 0 || /\s/.test(input[i - 1]))
    ) {
      // Das Minus in Hst-Ag-5 gehört zur Nummer.
      active = { start: i, words: [] };
      parts.push(active);
    } else {
      word += char;
    }
  }
  finishWord();
  const rules: Rule[] = parts.slice(1).map(({ start, words }) => ({
    field: "text",
    value: words.join(" "),
    exclude: input[start] !== "+",
  }));
  const { start, words } = active;
  const value = words.join(" ");
  const pending: "+" | "-" | null =
    start < 0 || value ? null : input[start] === "+" ? "+" : "-";
  return {
    required: parts[0].words,
    rules: mergeRules([], rules),
    plain: input.slice(0, parts[1]?.start).trim(),
    pending,
    start,
    value,
  };
}

export type Search = { q: string; rules: Rule[] };

export function conditions({ q, rules }: Search) {
  const { required, rules: typed } = parseSearch(q);
  return { required, rules: mergeRules(rules, typed) };
}

export function canRank({ required, rules }: ReturnType<typeof conditions>) {
  return (
    required.length > 0 || rules.some((r) => r.field === "text" && !r.exclude)
  );
}

// Ein Vorschlag ersetzt nur den letzten Abschnitt. Vorherige Vorzeichen und
// die normale Volltextsuche bleiben auch bei der Wahl eines Feldwerts erhalten.
export function acceptSearch({ q, rules }: Search, suggestion?: Rule): Search {
  const parsed = parseSearch(q);
  if (!suggestion)
    return { q: parsed.plain, rules: mergeRules(rules, parsed.rules) };
  const prefix = parseSearch(parsed.start < 0 ? "" : q.slice(0, parsed.start));
  return {
    q: prefix.plain,
    rules: mergeRules(rules, [...prefix.rules, suggestion]),
  };
}

// Bei gemischter Eingabe kommt die Aktion im Menü nach dem getippten Text,
// auch wenn die Vorzeichen noch nicht mit Enter bestätigt wurden.
export function editRule(search: Search, previous?: Rule, next?: Rule): Search {
  const { q, rules } = acceptSearch(search);
  const remaining = previous
    ? rules.filter((r) => ruleKey(r) !== ruleKey(previous))
    : rules;
  return { q, rules: next ? mergeRules(remaining, [next]) : remaining };
}

export function removeLast(search: Search): Search {
  const { q, rules } = acceptSearch(search);
  return { q, rules: rules.slice(0, -1) };
}
