import { isCustom, type conditions, type SearchField } from "./search.ts";

type Range = [number, number];
export type ResultField = Exclude<SearchField, "text" | "kind"> | "code";

// Pro Suchanfrage einmal vorbereiten. Auch „Fe3+“ und „01.2023“ sind wörtlich gemeint.
export function matchTerms(terms: string[]) {
  const patterns = terms
    .filter(Boolean)
    .map(
      (term) => new RegExp(term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "giu"),
    );
  return (value: string): Range[] => {
    const ranges: Range[] = [];
    for (const pattern of patterns) {
      for (const match of value.matchAll(pattern)) {
        ranges.push([match.index, match.index + match[0].length]);
      }
    }
    if (ranges.length < 2) return ranges;
    // Überlappungen wie „Rauch“ und „chquarz“ nur einmal darstellen.
    ranges.sort(([a], [b]) => a - b);
    const merged: Range[] = [];
    for (const range of ranges) {
      const last = merged.at(-1);
      if (last && last[1] > range[0]) last[1] = Math.max(last[1], range[1]);
      else merged.push(range);
    }
    return merged;
  };
}

export function resultMatches({
  required,
  rules,
}: ReturnType<typeof conditions>) {
  const included = rules.filter((r) => !r.exclude);
  const exact = (key: SearchField, value: string) =>
    included.some((r) => r.field === key && r.value === value);
  const words = (key: SearchField) =>
    included
      .filter((r) => r.field === key && r.value)
      .map((r) => r.value.trim());
  const full = [...required, ...words("text")];
  const fullText = matchTerms(full);
  const custom = new Map<string, ReturnType<typeof matchTerms>>();
  const byField = {
    code: fullText,
    mineral: fullText,
    place: fullText,
    companions: matchTerms([...full, ...words("companions")]),
    form: matchTerms([...full, ...words("form")]),
    country: () => [], // Das Land gehört nicht zum Volltextindex.
  };
  function field(
    key: ResultField,
    value: string,
    placeId?: number | null,
  ): Range[] {
    if (isCustom(key)) {
      if (exact(key, value)) return [[0, value.length]];
      if (!custom.has(key)) {
        const terms = [...full, ...words(key)];
        // Eingaben, Suchbegriffe und die lokalisierte Anzeige können sich unterscheiden.
        const variants = terms.flatMap((term) => {
          const date = /^(\d{4})-(\d{2})-(\d{2})$/.exec(term);
          if (date)
            return [
              `${date[3]}.${date[2]}.${date[1]}`,
              `${date[2]}/${date[3]}/${date[1]}`,
            ];
          return /^-?\d+[.,]\d+$/.test(term)
            ? [term.replace(/[.,]/, term.includes(",") ? "." : ",")]
            : [];
        });
        custom.set(key, matchTerms([...terms, ...variants]));
      }
      return custom.get(key)!(value);
    }
    const id = key === "place" ? String(placeId ?? "") : value;
    return key !== "code" && exact(key, id)
      ? [[0, value.length]]
      : byField[key](value);
  }

  // Der Index verbindet Erwerbsart, Quelle und Jahr. Auch eine Suche nach
  // „01.2023“ muss die beiden getrennten Angaben „01.“ und „2023“ markieren.
  function acquisition(kind: string, source: string, year: string) {
    const prefix = kind + " ";
    const beforeYear = prefix + source + (source.endsWith(".") ? "" : " ");
    const ranges = fullText(beforeYear + year);
    function part(start: number, value: string): Range[] {
      return ranges
        .filter(([a, b]) => a < start + value.length && b > start)
        .map(([a, b]) => [
          Math.max(0, a - start),
          Math.min(value.length, b - start),
        ]);
    }
    const kindHits: Range[] = exact("kind", kind)
      ? [[0, kind.length]]
      : part(0, kind);
    return {
      kind: kindHits,
      source: part(prefix.length, source),
      year: part(beforeYear.length, year),
    };
  }
  return { field, acquisition };
}
