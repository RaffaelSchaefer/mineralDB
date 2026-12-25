import { t } from "./i18n";
import type { ReactNode } from "react";
import { resultMatches, type ResultField } from "./matches";
import type { conditions } from "./search";

export function createHighlights(query: ReturnType<typeof conditions>) {
  const matches = resultMatches(query);
  function field(key: ResultField, value: string, placeId?: number | null) {
    return highlight(value, matches.field(key, value, placeId));
  }
  return { field, acquisition: matches.acquisition };
}

export type Highlights = ReturnType<typeof createHighlights>;

export function highlight(value: string, ranges: [number, number][]) {
  if (!ranges.length) return value;
  if (!value) return <mark>{t("Ohne Angabe", "Not specified")}</mark>;
  const parts: ReactNode[] = [];
  let end = 0;
  for (const [from, to] of ranges) {
    if (from > end) parts.push(value.slice(end, from));
    parts.push(<mark key={from}>{value.slice(from, to)}</mark>);
    end = to;
  }
  if (end < value.length) parts.push(value.slice(end));
  // In der Tabelle bleibt der erste Treffer stehen, der Text links und rechts darf schrumpfen.
  if (ranges[0][0] === 0) return parts;
  return (
    <span className="matchedText">
      <span>
        <bdi dir="ltr">{parts[0]}</bdi>
      </span>
      {parts[1]}
      <span>{parts.slice(2)}</span>
    </span>
  );
}
