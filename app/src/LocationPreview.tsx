import { t } from "./i18n.ts";
import { useEffect, useState } from "react";
import {
  Button,
  Checkbox,
  Radio,
  RadioGroup,
} from "@fluentui/react-components";
import { Edit16Regular, Location16Regular } from "@fluentui/react-icons";
import { Marker, type Map as MapLibre } from "maplibre-gl";
import { number, type Notice, type Place } from "./api";
import { coordinateLabel } from "./coordinates";
import { mapPoints } from "./mapPoints";
import { LocationSource } from "./LocationSource";
import { localities } from "./PlaceResults";
import {
  candidateType,
  matchNote,
  selectMines,
  type Group,
  type Selection,
} from "./locationSelection";
import type { Candidate } from "./locationMatch";

type Props = {
  group: Group;
  map: MapLibre | null;
  selected: Selection;
  select: (next: Selection) => void;
  manual: (place: Place) => void;
  notify: Notice;
};

export function LocationPreview({
  group,
  map,
  selected,
  select,
  manual,
  notify,
}: Props) {
  const { place, match } = group.rows[0];
  const saved = selected.get(place.id);
  const [alternative, setAlternative] = useState(
    !!saved && saved === match?.alternative,
  );
  const point = alternative ? match?.alternative : match?.point;
  const nearby = match?.kind === "nearby";
  const single = group.rows.length === 1;
  useEffect(() => {
    if (!map) return;
    if (!point) {
      // Nie den zuvor geprüften Vorschlag als Lage eines offenen Orts zeigen.
      const area = mapPoints([place]).areas[0];
      map.jumpTo({ center: area?.position ?? [0, 20], zoom: area?.zoom ?? 0 });
      return;
    }
    const center: [number, number] = [point.lon, point.lat];
    const marker = new Marker({ color: "#c14900" })
      .setLngLat(center)
      .addTo(map);
    marker.getElement().title = point.name;
    marker.getElement().setAttribute("aria-label", point.name);
    map.jumpTo({
      center,
      zoom: nearby ? 10 : point.type === "Abbaustelle" ? 14 : 12,
    });
    return () => {
      marker.remove();
    };
  }, [map, point, nearby, place]);

  function choose(candidate: Candidate) {
    const next = new Map(selected);
    if (candidate === saved) next.delete(place.id);
    else next.set(place.id, candidate);
    select(next);
  }
  return (
    <section className="locationPreview" aria-label={t("Vorschau", "Preview")}>
      {point && match ? (
        <>
          <div className="locationLine">
            <h2>{point.name}</h2>
            <LocationSource url={point.source} notify={notify} />
          </div>
          <div className="previewCoords">
            {candidateType(point)} · {coordinateLabel(point.lat, point.lon)}
          </div>
          {single ? (
            <p>{place.name}</p>
          ) : (
            <details className="locationAliases">
              <summary>
                {localities(group.rows.length)}{" "}
                {t("in der Sammlung", "in the collection")}
              </summary>
              {group.rows.map((row) => (
                <div className="locationAlias" key={row.place.id}>
                  <Checkbox
                    checked={selected.has(row.place.id)}
                    label={row.place.name}
                    onChange={(_, d) =>
                      select(selectMines(selected, [row], !!d.checked))
                    }
                  />
                  <span>{number(row.place.count)}</span>
                </div>
              ))}
            </details>
          )}
          {single && <small>{matchNote(match)}</small>}
          {match.kind === "locality" && (
            <p className="locationHint">
              {t(
                "Die Position zeigt den Ort oder das Gelände. Der genaue Fundpunkt ist unbekannt.",
                "This marker shows the place or area. The exact collection site is unknown.",
              )}
            </p>
          )}
          {nearby && (
            <p className="locationHint">
              {t(
                "Der Punkt dient zur Orientierung. Lege die genaue Fundstelle selbst fest.",
                "This marker is a guide. Set the exact collection site manually.",
              )}
            </p>
          )}
          {match.kind === "review" && match.alternative && (
            <RadioGroup
              aria-label={t(
                "Vorschläge auf der Karte vergleichen",
                "Compare suggestions on the map",
              )}
              value={alternative ? "other" : "first"}
              onChange={(_, d) => setAlternative(d.value === "other")}
            >
              {[match.point, match.alternative].map((candidate, i) => (
                <Radio
                  key={i}
                  value={i ? "other" : "first"}
                  label={
                    candidate.name +
                    " · " +
                    candidateType(candidate) +
                    (saved === candidate
                      ? t(" (ausgewählt)", " (selected)")
                      : "")
                  }
                />
              ))}
            </RadioGroup>
          )}
          {single && (
            <div className="tools">
              {match.kind !== "mine" && !nearby && (
                <Button
                  size="small"
                  appearance={saved === point ? "subtle" : "secondary"}
                  icon={<Location16Regular />}
                  onClick={() => choose(point)}
                >
                  {saved === point
                    ? t("Aus Auswahl entfernen", "Remove from selection")
                    : saved
                      ? t("Auswahl ändern", "Change selection")
                      : t("Position auswählen", "Select position")}
                </Button>
              )}
              <Button
                size="small"
                appearance={nearby ? "secondary" : "subtle"}
                icon={<Edit16Regular />}
                onClick={() => manual(place)}
              >
                {t("Manuell verorten", "Set position manually")}
              </Button>
            </div>
          )}
        </>
      ) : (
        <>
          <h2>{place.name}</h2>
          <p>
            {t(
              "Kein passender Eintrag im lokalen Ortsverzeichnis.",
              "No match in the offline gazetteer.",
            )}
          </p>
          <Button
            size="small"
            icon={<Edit16Regular />}
            onClick={() => manual(place)}
          >
            {t("Manuell verorten", "Set position manually")}
          </Button>
        </>
      )}
    </section>
  );
}
