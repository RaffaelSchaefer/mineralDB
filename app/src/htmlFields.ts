import { amount, type Meta, type Row } from "./api.ts";
import { formatCoordinates } from "./coordinates.ts";
import { formatCustomValue } from "./customFields.ts";
import { allFields, fieldLabel, type FactField } from "./factFields.ts";
import { locale, t } from "./i18n.ts";
import { mineralInfo } from "./mineralInfo.ts";
import {
  acquisitionKind,
  customKey,
  searchFieldLabel,
  type CustomKey,
} from "./search.ts";

export type HtmlRow = Omit<
  Row,
  "photo" | "favorite" | "hidden" | "reference"
> & {
  price: string;
  provenance: string;
};

const basic = [
  "code",
  "mineral",
  "place",
  "country",
  "companions",
  "form",
] as const;
const personal = [
  ["kind", "Erwerbsart", "Acquisition type"],
  ["source", "Quelle", "Source"],
  ["year", "Jahr", "Year"],
  ["price", "Preis", "Price"],
  ["value", "Wert", "Value"],
  ["provenance", "Vorbesitz", "Previous owner"],
  ["coordinates", "Genaue Koordinaten", "Exact coordinates"],
] as const;
type PrivateKey = (typeof personal)[number][0];

export type HtmlField = { label: string; selected: boolean } & (
  | { group: "basic"; key: (typeof basic)[number] }
  | { group: "facts"; key: FactField }
  | { group: "private"; key: PrivateKey }
  | { group: "custom"; key: CustomKey }
);

export function htmlFields(meta: Meta): HtmlField[] {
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
    ...personal.map(([key, de, en]) => ({
      group: "private" as const,
      key,
      label: t(de, en),
      selected: false,
    })),
    ...meta.customFields.map((field) => ({
      group: "custom" as const,
      key: customKey(field),
      label: field.name,
      selected: false,
    })),
  ];
}

function privateValue(key: PrivateKey, row: HtmlRow, meta: Meta) {
  switch (key) {
    case "kind":
      return acquisitionKind(row.kind);
    case "value":
      return amount(row);
    case "coordinates": {
      const place = meta.places.find((p) => p.id === row.placeId);
      return place?.lat != null && place.lon != null
        ? formatCoordinates(place.lat, place.lon)
        : "";
    }
    default:
      return row[key];
  }
}

// Nur explizit gewählte Werte weitergeben, auch bei Überschriften und Berechnungen.
export function htmlCard(row: HtmlRow, meta: Meta, fields: HtmlField[]) {
  const details: [string, string][] = [];
  let title = "";
  let subtitle = "";
  let place = "";
  const facts = fields.flatMap((f) => (f.group === "facts" ? [f.key] : []));
  const info = facts.length
    ? mineralInfo(row.mineral, facts, meta.mineralEdits)
    : undefined;
  const properties = info?.groups.flat();
  for (const { key, label, group } of fields) {
    if (group === "facts") {
      const fact = properties?.find((f) => f.field === key);
      if (fact) details.push([fact.label, fact.value]);
      if (key === "composition" && info?.chemistry) {
        const percent = new Intl.NumberFormat(locale(), {
          style: "percent",
          maximumSignificantDigits: 4,
        });
        const shares = info.chemistry.elements.map(
          ({ symbol, massPercent }) =>
            symbol + " " + percent.format(massPercent / 100),
        );
        details.push([
          t("Zusammensetzung (Massenanteil)", "Composition (mass fraction)"),
          shares.join(" · "),
        ]);
      }
    } else if (group === "custom") {
      const field = meta.customFields.find((f) => customKey(f) === key);
      if (!field) continue;
      const value = formatCustomValue(field, row.customValues[field.id]);
      if (value) details.push([label, value]);
    } else if (group === "private") {
      const value = privateValue(key, row, meta);
      if (value) details.push([label, value]);
    } else if (key === "mineral") title = row.mineral;
    else if (key === "code") subtitle = row.code;
    else if (key === "place") place = row.place;
    else if (row[key]) details.push([label, row[key]]);
  }
  return { id: row.id, title, subtitle, place, details };
}
