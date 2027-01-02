import { amount, type Meta, type Row } from "./api.ts";
import { formatCoordinates } from "./coordinates.ts";
import { formatCustomValue } from "./customFields.ts";
import { t } from "./i18n.ts";
import {
  publicHtmlCard,
  publicHtmlFields,
  type PublicHtmlField,
} from "./publicHtml.ts";
import { acquisitionKind, customKey, type CustomKey } from "./search.ts";

export type HtmlRow = Omit<
  Row,
  "photo" | "favorite" | "hidden" | "reference"
> & {
  price: string;
  provenance: string;
};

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

export type HtmlField =
  | PublicHtmlField
  | ({ label: string; selected: boolean } & (
      | { group: "private"; key: PrivateKey }
      | { group: "custom"; key: CustomKey }
    ));

export function htmlFields(meta: Meta): HtmlField[] {
  return [
    ...publicHtmlFields(),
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

export function htmlCard(row: HtmlRow, meta: Meta, fields: HtmlField[]) {
  const card = publicHtmlCard(
    row,
    fields.filter((f) => f.group === "basic" || f.group === "facts"),
    meta.mineralEdits,
  );
  for (const { key, label, group } of fields) {
    if (group === "custom") {
      const field = meta.customFields.find((f) => customKey(f) === key);
      if (!field) continue;
      const value = formatCustomValue(field, row.customValues[field.id]);
      if (value) card.details.push([label, value]);
    } else if (group === "private") {
      const value = privateValue(key, row, meta);
      if (value) card.details.push([label, value]);
    }
  }
  return card;
}
