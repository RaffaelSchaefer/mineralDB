import type { Place } from "./api";

// Approximate centres from the Fluent study. More specific areas win over
// their enclosing region. These positions never become place coordinates.
const regions: [name: string, lat: number, lon: number, aliases?: string[]][] =
  [
    ["Binntal", 46.37, 8.21],
    ["Wallis", 46.2, 7.7, ["Oberwallis"]],
    ["Graubünden", 46.65, 9.6],
    ["Uri", 46.7, 8.6],
    ["Tessin", 46.35, 8.85],
    ["Baveno", 45.91, 8.5],
    ["Lago Maggiore", 45.95, 8.65],
    ["Val d’Ossola", 46.12, 8.28, ["Ossola"]],
    ["Schwarzwald", 48.15, 8.15],
    ["Odenwald", 49.7, 8.85],
    ["Eifel", 50.3, 6.9],
    ["Saarland", 49.4, 6.95],
    [
      "Nahe/Hunsrück",
      49.65,
      7.35,
      ["Baumholder", "Idar-Oberstein", "Hunsrück", "Rhein-Hunsrück-Kreis"],
    ],
    ["Rheinland-Pfalz", 49.55, 7.8, ["Pfalz", "Rheinland Pfalz"]],
    ["Taunus", 50.25, 8.3],
    ["Siegerland", 50.85, 8],
    ["Sauerland", 51.25, 8.1],
    ["Harz", 51.75, 10.6],
    ["Sachsen", 50.7, 13],
    ["Fichtelgebirge", 50.05, 11.85],
    ["Oberpfalz", 49.6, 12.2],
    ["Tirol", 47.1, 11.4],
    ["Salzburg", 47.2, 13, ["Salzburger Land"]],
    ["Steiermark", 47.3, 14.8],
    ["Kärnten", 46.75, 13.8],
    ["Vogesen", 48.1, 7.1],
  ];

const regionByName = new Map<string, number>();
regions.forEach(([name, , , aliases = []], index) => {
  for (const key of [name, ...aliases])
    regionByName.set(key.toLowerCase(), index);
});
const phrases = [...regionByName].filter(([name]) => name.includes(" "));

function matchRegion(name: string) {
  // Match whole words including compounds: Uri must not match Ligurien,
  // Sachsen must not match Niedersachsen or Sachsen-Anhalt.
  const text = name.toLowerCase().replace(/\s*-\s*/g, "-");
  let best = regions.length;
  for (const word of text.match(/[\p{L}]+(?:-[\p{L}]+)*/gu) ?? []) {
    const index = regionByName.get(word);
    if (index !== undefined && index < best) best = index;
  }
  for (const [phrase, index] of phrases) {
    if (text.includes(phrase)) best = Math.min(best, index);
  }
  return regions[best];
}

export type MapPoint = {
  name: string;
  position: [number, number];
  exact: boolean;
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
        places: [place],
        count: place.count,
      });
      continue;
    }
    const region = matchRegion(place.name);
    if (!region) continue;
    const [name, lat, lon] = region;
    let group = regionsFound.get(name);
    if (!group) {
      group = {
        name,
        position: [lon, lat],
        exact: false,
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
