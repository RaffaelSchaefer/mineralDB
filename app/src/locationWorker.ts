import { createMatcher, type Match, type Reference } from "./locationMatch";
import type { Place } from "./api";

export type Scan = {
  files: string[];
  places: Pick<Place, "name" | "country">[];
};
export type Progress =
  | { done: number }
  | { matches: (Match | undefined)[] }
  | { error: string };

async function readFile(file: string): Promise<Reference[]> {
  const response = await fetch(file);
  if (!response.ok) throw new Error("Ortsverzeichnis fehlt.");
  const data = await response.arrayBuffer();
  // Ein lokaler Server kann den komprimierten Inhalt schon entpackt haben.
  if (new Uint8Array(data)[0] !== 0x1f)
    return JSON.parse(new TextDecoder().decode(data));
  const stream = new Blob([data])
    .stream()
    .pipeThrough(new DecompressionStream("gzip"));
  return new Response(stream).json();
}

async function scan({ files, places }: Scan) {
  const refs = (await Promise.all(files.map(readFile))).flat();
  const match = createMatcher(refs);
  const matches = places.map((place, i) => {
    if (i % 250 === 0) self.postMessage({ done: i });
    return match(place);
  });
  self.postMessage({ matches });
}

self.onmessage = ({ data }: MessageEvent<Scan>) => {
  scan(data).catch(() =>
    self.postMessage({
      error: "Das lokale Ortsverzeichnis konnte nicht gelesen werden.",
    }),
  );
};
