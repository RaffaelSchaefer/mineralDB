// Nur gleich klingende Schreibweisen zusammenführen, keine ganzen Silben
// auslassen. Gerade bei Mineralen unterscheiden sich oft nur die Endungen.
function sound(text: string) {
  return text
    .replaceAll("ä", "ae")
    .replaceAll("ö", "oe")
    .replaceAll("ü", "ue")
    .replaceAll("ß", "ss")
    .replaceAll("ph", "f")
    .replaceAll("th", "t")
    .replaceAll("qu", "kw")
    .replace(/c(?=[eiy])/g, "z")
    .replace(/c(?!h)/g, "k")
    .replaceAll("z", "ts")
    .replaceAll("y", "i");
}

// Höchstens zwei Änderungen suchen, ein Buchstabendreher zählt als eine.
function distance(a: string, b: string, limit: number): number {
  if (a === b) return 0;
  if (!limit || Math.abs(a.length - b.length) > limit) return Infinity;
  let i = 0;
  while (a[i] === b[i]) i++;
  if (i === a.length || i === b.length) return Math.abs(a.length - b.length);
  return (
    1 +
    Math.min(
      distance(a.slice(i + 1), b.slice(i + 1), limit - 1),
      distance(a.slice(i + 1), b.slice(i), limit - 1),
      distance(a.slice(i), b.slice(i + 1), limit - 1),
      a[i] === b[i + 1] && a[i + 1] === b[i]
        ? distance(a.slice(i + 2), b.slice(i + 2), limit - 1)
        : Infinity,
    )
  );
}

export function correction(
  text: string,
  names: readonly string[],
): string | undefined {
  const query = text.trim().toLowerCase();
  if (query.length < 4 || query.length > 120) return;
  const key = sound(query);
  const numbers = query.match(/\d+/g)?.join(",");
  let limit = query.length >= 8 ? 2 : 1;
  let best: string | undefined;
  for (const name of names) {
    const candidate = name.trim().toLowerCase();
    // Ein noch unvollständiger Name gehört in die Vorschlagsliste.
    if (candidate.startsWith(query)) return;
    if (
      !limit ||
      Math.abs(candidate.length - query.length) > query.length / 2 ||
      candidate.match(/\d+/g)?.join(",") !== numbers
    )
      continue;
    const edits =
      sound(candidate) === key ? 1 : distance(query, candidate, limit);
    if (edits <= limit) {
      best = name;
      // Bei Gleichstand gewinnt der erste Vorschlag aus der Sammlung.
      limit = edits - 1;
    }
  }
  return best;
}
