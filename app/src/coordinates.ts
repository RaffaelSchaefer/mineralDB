const decimal = /\d+(?:[.,]\d+)?/.source;
const angle = new RegExp(
  String.raw`^(?:([NSOEW])\s?)?([+-]?)(${decimal})(?:\s?°(?:\s?(${decimal})\s?'(?:\s?(${decimal})\s?")?)?)?(?:\s?([NSOEW]))?$`,
);

function degrees(text: string, axis: "lat" | "lon") {
  const parts = angle.exec(text);
  if (!parts) return;
  const [, prefix, sign, whole, minutes, seconds, suffix] = parts;
  const direction = prefix || suffix;
  if (direction) {
    if (prefix && suffix) return;
    if (!(axis === "lat" ? "NS" : "OEW").includes(direction)) return;
    if (sign && (sign === "-") !== "SW".includes(direction)) return;
  }
  // Nur die kleinste angegebene Einheit darf Nachkommastellen haben.
  if (minutes && /[.,]/.test(whole)) return;
  if (seconds && /[.,]/.test(minutes)) return;
  const [d, m, s] = [whole, minutes, seconds].map((n) =>
    n ? Number(n.replace(",", ".")) : 0,
  );
  if (m >= 60 || s >= 60) return;
  const value = d + m / 60 + s / 3600;
  return sign === "-" || direction === "S" || direction === "W"
    ? -value
    : value;
}

export function parseCoordinates(value: string) {
  if (value.length > 1000) return;
  const text = value
    .trim()
    .toUpperCase()
    .replace(/\s+/g, " ")
    .replace(/−/g, "-")
    .replace(/º/g, "°")
    .replace(/[′’‘`]/g, "'")
    .replace(/″|”|“|''/g, '"')
    // Auch kompakte GPS-Angaben wie 46°21′N8°11′O zulassen.
    .replace(/[NS](?=[+\d-])|[\d°'"](?=[OEW])/g, "$& ");
  // „46,36“ kann noch die erste Dezimalzahl sein. „46,36,8“ lässt sich
  // auf zwei Arten aufteilen. In beiden Fällen auf eine klare Eingabe warten.
  if (angle.test(text)) return;
  let pair;
  for (const { index } of text.matchAll(/[,; ]/g)) {
    const lat = degrees(text.slice(0, index).trim(), "lat");
    if (lat === undefined) continue;
    const lon = degrees(text.slice(index + 1).trim(), "lon");
    if (lon === undefined) continue;
    if (pair) return;
    pair = { lat, lon };
  }
  if (pair && Math.abs(pair.lat) <= 90 && Math.abs(pair.lon) <= 180)
    return pair;
}

// Keine Rundung beim erneuten Bearbeiten gespeicherter Koordinaten.
const german = new Intl.NumberFormat("de-DE", {
  useGrouping: false,
  maximumSignificantDigits: 17,
});

export function formatCoordinates(lat: number, lon: number) {
  return `${german.format(lat)}; ${german.format(lon)}`;
}

const degreesLabel = new Intl.NumberFormat("de-DE", {
  maximumFractionDigits: 6,
});

export function coordinateLabel(lat: number, lon: number) {
  const north = degreesLabel.format(Math.abs(lat)) + (lat < 0 ? "° S" : "° N");
  const east = degreesLabel.format(Math.abs(lon)) + (lon < 0 ? "° W" : "° O");
  return `${north}, ${east}`;
}
