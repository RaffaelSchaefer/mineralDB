import type { Place } from "./api";
import labels from "./mapLabels.json" with { type: "json" };

// Natural Earth 1:10m v5.1.1 (public domain, https://www.naturalearthdata.com/).
// Admin 0 LABEL_Y/X and selected Admin 1 latitude/longitude, rounded to 0.001°.
// The country names follow the catalogue. Aliases include English and legacy names.
type Label = [name: string, lat: number, lon: number, ...aliases: string[]];
const countries = new Map<string, Label>();
const states = new Map<string, { country: string; label: Label }>();
function nameKey(text: string) {
  return text
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replaceAll("ß", "ss")
    .replace(/\s*-\s*/g, "-")
    .replace(/\s+/g, " ")
    .replace(/\.$/, "");
}
for (const label of labels.countries as Label[]) {
  const [name, , , ...aliases] = label;
  for (const alias of [name, ...aliases]) countries.set(nameKey(alias), label);
}
for (const [country, rows] of Object.entries(labels.states)) {
  for (const label of rows as Label[]) {
    const [name, , , ...aliases] = label;
    for (const alias of [name, ...aliases])
      states.set(nameKey(alias), { country, label });
  }
}

// Approximate centres from the Fluent study. More specific areas win over
// their enclosing region. These positions never become place coordinates.
const regions: [country: string, ...label: Label][] = [
  ["Schweiz", "Binntal", 46.37, 8.21],
  ["Schweiz", "Wallis", 46.2, 7.7, "Oberwallis"],
  ["Schweiz", "Graubünden", 46.65, 9.6],
  ["Schweiz", "Uri", 46.7, 8.6],
  ["Schweiz", "Tessin", 46.35, 8.85],
  ["Italien", "Baveno", 45.91, 8.5],
  ["Italien", "Lago Maggiore", 45.95, 8.65],
  ["Italien", "Val d’Ossola", 46.12, 8.28, "Ossola"],
  ["Deutschland", "Schwarzwald", 48.15, 8.15],
  ["Deutschland", "Odenwald", 49.7, 8.85],
  ["Deutschland", "Eifel", 50.3, 6.9],
  ["Deutschland", "Saarland", 49.4, 6.95],
  [
    "Deutschland",
    "Nahe/Hunsrück",
    49.65,
    7.35,
    "Baumholder",
    "Idar-Oberstein",
    "Hunsrück",
    "Rhein-Hunsrück-Kreis",
  ],
  ["Deutschland", "Rheinland-Pfalz", 49.55, 7.8, "Pfalz", "Rheinland Pfalz"],
  ["Deutschland", "Taunus", 50.25, 8.3],
  ["Deutschland", "Siegerland", 50.85, 8],
  ["Deutschland", "Sauerland", 51.25, 8.1],
  ["Deutschland", "Harz", 51.75, 10.6],
  ["Deutschland", "Sachsen", 50.7, 13],
  ["Deutschland", "Fichtelgebirge", 50.05, 11.85],
  ["Deutschland", "Oberpfalz", 49.6, 12.2],
  ["Österreich", "Tirol", 47.1, 11.4],
  ["Österreich", "Salzburg", 47.2, 13, "Salzburger Land"],
  ["Österreich", "Steiermark", 47.3, 14.8],
  ["Österreich", "Kärnten", 46.75, 13.8],
  ["Frankreich", "Vogesen", 48.1, 7.1],
];

const regionByName = new Map<string, number>();
regions.forEach(([, name, , , ...aliases], index) => {
  for (const alias of [name, ...aliases])
    regionByName.set(nameKey(alias), index);
});
const phrases = [...regionByName].filter(([name]) => name.includes(" "));

function matchRegion(name: string, country?: string) {
  // Match whole words including compounds: Uri must not match Ligurien,
  // Sachsen must not match Niedersachsen or Sachsen-Anhalt.
  const text = nameKey(name);
  let best = regions.length;
  for (const word of text.match(/[\p{L}]+(?:-[\p{L}]+)*/gu) ?? []) {
    const index = regionByName.get(word);
    if (index !== undefined && index < best) best = index;
  }
  for (const [phrase, index] of phrases) {
    if (text.includes(phrase)) best = Math.min(best, index);
  }
  const region = regions[best];
  if (!region || (country && region[0] !== country)) return;
  const [, ...label] = region;
  return label;
}

// Prefer specific areas. Match whole place components for larger units,
// e.g. “New Mexico” is a US state and “Mexico” is a country.
function estimate(place: Place) {
  const parts = place.name.split(/[,;]/).map(nameKey).filter(Boolean);
  const last = parts.at(-1) ?? "";
  const lastState = states.get(last);
  const country =
    countries.get(nameKey(place.country ?? "")) ?? countries.get(last);
  const region = matchRegion(place.name, country?.[0] ?? lastState?.country);
  if (region) return { label: region, zoom: 8 };
  for (const part of parts.reverse()) {
    const state = states.get(part);
    if (state && (!country || state.country === country[0])) {
      return { label: state.label, zoom: 5 };
    }
  }
  if (country) return { label: country, zoom: 3.5 };
  // Some records omit the comma, e.g. “Attika Griechenland”. Avoid
  // interpreting English island names like “Vancouver Island” as Iceland.
  const tail = last.slice(last.lastIndexOf(" ") + 1);
  const suffix = tail !== "island" && countries.get(tail);
  if (suffix) return { label: suffix, zoom: 3.5 };
}

export type MapPoint = {
  name: string;
  position: [number, number];
  exact: boolean;
  zoom: number;
  places: Place[];
  count: number;
};

export function mapPoints(places: Place[]) {
  const regionsFound = new Map<string, MapPoint>();
  const exact: MapPoint[] = [];
  for (const place of places) {
    if (place.lat != null && place.lon != null) {
      exact.push({
        name: place.name,
        position: [place.lon, place.lat],
        exact: true,
        zoom: 10,
        places: [place],
        count: place.count,
      });
      continue;
    }
    const region = estimate(place);
    if (!region) continue;
    const [name, lat, lon] = region.label;
    let group = regionsFound.get(name);
    if (!group) {
      group = {
        name,
        position: [lon, lat],
        exact: false,
        zoom: region.zoom,
        places: [],
        count: 0,
      };
      regionsFound.set(name, group);
    }
    group.places.push(place);
    group.count += place.count;
  }
  const areas = [...regionsFound.values()].sort((a, b) => b.count - a.count);
  return { areas, exact, points: [...exact, ...areas] };
}

type Pixel = { x: number; y: number };

// Project and place each marker on the same world copy, even while panning
// across the date line. Leave the stored coordinates untouched.
export function displayPosition(
  [lon, lat]: MapPoint["position"],
  center: number,
): MapPoint["position"] {
  return [lon + 360 * Math.round((center - lon) / 360), lat];
}

export function pinSize(count: number) {
  return Math.min(66, Math.round(27 + Math.sqrt(count) * 0.54));
}

type Pin = Pixel & {
  points: MapPoint[];
  count: number;
  offset: [number, number];
};

// Keep confirmed positions fixed. Allow small label offsets for approximate
// centres so the separate areas in the Alps stay readable at overview zoom.
// At lower zoom or for coincident coordinates, show one summed button.
export function layoutPins(
  points: MapPoint[],
  project: (position: MapPoint["position"]) => Pixel,
  zoom: number,
) {
  const pins: Pin[] = [];
  for (const point of points) {
    const origin = project(point.position);
    const radius = pinSize(point.count) / 2;
    const range = point.exact ? 0 : Math.min(49, Math.max(0, (zoom - 4) * 32));
    let closest: Pin | undefined;
    let closestDistance = Infinity;
    let placed = false;
    for (let d = 0; d <= range && !placed; d += 7) {
      const samples = d === 0 ? 1 : 16;
      for (let i = 0; i < samples; i++) {
        const angle = (i * 2 * Math.PI) / samples;
        const dx = d * Math.cos(angle),
          dy = d * Math.sin(angle);
        const x = origin.x + dx,
          y = origin.y + dy;
        let clear = true;
        for (const pin of pins) {
          const gap = Math.hypot(pin.x - x, pin.y - y);
          if (gap < radius + pinSize(pin.count) / 2 + 4) {
            if (gap < closestDistance && d === 0) {
              closest = pin;
              closestDistance = gap;
            }
            clear = false;
            if (d) break;
          }
        }
        if (clear) {
          pins.push({
            x,
            y,
            points: [point],
            count: point.count,
            offset: [dx, dy],
          });
          placed = true;
          break;
        }
      }
    }
    if (!placed && closest) {
      closest.points.push(point);
      closest.count += point.count;
      // A growing cluster can now cover a neighbouring button.
      for (let i = 0; i < pins.length; i++) {
        const other = pins[i];
        if (other === closest) continue;
        const distance = Math.hypot(closest.x - other.x, closest.y - other.y);
        if (
          distance <
          (pinSize(closest.count) + pinSize(other.count)) / 2 + 3
        ) {
          closest.points.push(...other.points);
          closest.count += other.count;
          pins.splice(i, 1);
          i = -1;
        }
      }
    }
  }
  return pins;
}
