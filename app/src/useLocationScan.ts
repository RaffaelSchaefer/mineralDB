import { useEffect, useState } from "react";
import type { Place } from "./api";
import type { Result } from "./locationSelection";
import type { Progress, Scan } from "./locationWorker";
import wiki from "./gazetteer/wikidata.json.gz?url";
import osm from "./gazetteer/osm.json.gz?url";
import geo from "./gazetteer/geonames.json.gz?url";

// Der Index lebt nur für einen Durchlauf. Beim Verlassen der Vorschau wird
// ein noch laufender Abgleich mitsamt den entpackten Ortsdaten freigegeben.
export function useLocationScan(places: Place[]) {
  const [attempt, setAttempt] = useState(0);
  const [progress, setProgress] = useState<{
    rows?: Result[];
    done?: number;
    error?: string;
  }>({});
  useEffect(() => {
    let worker: Worker;
    function fail(error: string) {
      worker?.terminate();
      setProgress({ error });
    }
    const failed = "Die Fundorterkennung konnte nicht gestartet werden.";
    try {
      worker = new Worker(new URL("./locationWorker.ts", import.meta.url), {
        type: "module",
      });
      worker.onerror = () => fail(failed);
      worker.onmessage = ({ data }: MessageEvent<Progress>) => {
        if ("error" in data) return fail(data.error);
        if ("done" in data) return setProgress(data);
        worker.terminate();
        setProgress({
          rows: places.map((place, i) => ({ place, match: data.matches[i] })),
        });
      };
      const scan: Scan = {
        files: [wiki, osm, geo].map(
          (file) => new URL(file, document.baseURI).href,
        ),
        places: places.map(({ name, country }) => ({ name, country })),
      };
      worker.postMessage(scan);
      return () => worker.terminate();
    } catch {
      fail(failed);
    }
  }, [places, attempt]);
  return {
    ...progress,
    retry: () => {
      setProgress({});
      setAttempt((n) => n + 1);
    },
  };
}
