import type { Row } from "./api.ts";
import { allFields, fieldLabel, type FactField } from "./factFields.ts";
import { setLanguage, t, type Language } from "./i18n.ts";
import type { MineralEdits } from "./mineralEdits.ts";
import { chemistryFormat, mineralInfo } from "./mineralInfo.ts";
import { searchFieldLabel } from "./search.ts";

const basic = [
  "code",
  "mineral",
  "place",
  "country",
  "companions",
  "form",
] as const;

type PublicHtmlRow = Pick<Row, "id" | (typeof basic)[number]>;
export type PublicHtmlField = { label: string; selected: boolean } & (
  | { group: "basic"; key: (typeof basic)[number] }
  | { group: "facts"; key: FactField }
);

export function publicHtmlFields(): PublicHtmlField[] {
  return [
    ...basic.map((key) => ({
      group: "basic" as const,
      key,
      label: key === "code" ? t("Nummer", "Number") : searchFieldLabel(key),
      selected: true,
    })),
    ...allFields.map((key) => ({
      group: "facts" as const,
      key,
      label: fieldLabel(key),
      selected: key === "formula" || key === "system",
    })),
  ];
}

// Nur explizit gewählte Werte weitergeben, auch bei Überschriften und Berechnungen.
export function publicHtmlCard(
  row: PublicHtmlRow,
  fields: PublicHtmlField[],
  edits?: MineralEdits,
) {
  const details: [string, string][] = [];
  let title = "";
  let subtitle = "";
  let place = "";
  const facts = fields.flatMap((f) => (f.group === "facts" ? [f.key] : []));
  const info = facts.length
    ? mineralInfo(row.mineral, facts, edits)
    : undefined;
  const properties = info?.groups.flat();
  for (const { key, label, group } of fields) {
    if (group === "facts") {
      const fact = properties?.find((f) => f.field === key);
      if (fact) {
        const { value, mineralClass } = fact;
        details.push([
          fact.label,
          mineralClass ? value + " – " + mineralClass : value,
        ]);
      }
      if (key === "composition" && info?.chemistry) {
        const percent = chemistryFormat("percent");
        const shares = info.chemistry.elements.map(
          ({ symbol, massPercent }) =>
            symbol + " " + percent.format(massPercent / 100),
        );
        details.push([
          t("Zusammensetzung (Massenanteil)", "Composition (mass fraction)"),
          shares.join(" · "),
        ]);
      }
    } else if (key === "mineral") title = row.mineral;
    else if (key === "code") subtitle = row.code;
    else if (key === "place") place = row.place;
    else if (row[key]) details.push([label, row[key]]);
  }
  return { id: row.id, title, subtitle, place, details };
}

// Einsprungpunkt für den eingebetteten MCP-Renderer ohne lokale Anpassungen.
export function htmlCards(input: string): string {
  const {
    language: lang,
    fields,
    rows,
  }: {
    language: Language;
    fields: string[];
    rows: PublicHtmlRow[];
  } = JSON.parse(input);
  setLanguage(lang);
  const selected = publicHtmlFields().filter((f) => fields.includes(f.key));
  return JSON.stringify(rows.map((row) => publicHtmlCard(row, selected)));
}
