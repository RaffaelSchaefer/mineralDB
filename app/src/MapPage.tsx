import {
  useCallback,
  useEffect,
  useEffectEvent,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  Button,
  SearchBox,
  Tab,
  TabList,
  MessageBar,
  MessageBarBody,
  MessageBarActions,
} from "@fluentui/react-components";
import {
  Map as MapLibre,
  NavigationControl,
  AttributionControl,
  LngLatBounds,
  setWorkerUrl,
} from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import worker from "maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url";
import { number, request, type Meta, type Notice, type Place } from "./api";
import {
  ArrowLeft16Regular,
  ArrowUndo20Regular,
  GlobeSearch20Regular,
} from "@fluentui/react-icons";
import { Confirm } from "./shared";
import { LocationReview } from "./LocationReview";
import { unlocated } from "./locationSelection";
import "./locations.css";
import { mapPoints, type MapPoint } from "./mapPoints";
import type { Country } from "./countries";
import { showMarkers } from "./mapMarkers";
import { PlaceResults } from "./PlaceResults";
import { PlacePosition } from "./PlacePosition";
import { PlaceAtlas } from "./Atlas";
setWorkerUrl(new URL(worker, document.baseURI).href);
type Props = {
  meta: Meta;
  atlas: boolean;
  locationSuggestions: boolean;
  mark: (dirty: boolean) => void;
  guard: (action: () => void) => void;
  focus: number | null;
  dark: boolean;
  notify: Notice;
  refresh: () => void;
  countries: Map<string, Country>;
  countryQuery?: string;
  related: (target: Place | string, countryQuery?: string) => void;
};
export default function MapPage({
  meta,
  atlas,
  locationSuggestions,
  mark,
  guard,
  focus,
  dark,
  notify,
  refresh,
  countries,
  countryQuery,
  related,
}: Props) {
  const { areas, exact, points } = useMemo(
    () => mapPoints(meta.places),
    [meta.places],
  );
  const [picked, setPicked] = useState(focus);
  // null is the area overview, [] lists all places, otherwise drill into a pin.
  const [group, setGroup] = useState<MapPoint[] | null>(
    focus != null && countryQuery === undefined ? [] : null,
  );
  const [byCountry, setByCountry] = useState(countryQuery !== undefined);
  const [q, setQ] = useState(countryQuery ?? "");
  const [offline, setOffline] = useState(false);
  const selected = meta.places.find((p) => p.id === picked);
  const [map, setMap] = useState<MapLibre | null>(null);
  const [review, setReview] = useState<Place[]>();
  const [editing, setEditing] = useState(false);
  const [undo, setUndo] = useState<"confirm" | "running">();
  const previous = useRef<{ center: [number, number]; zoom: number } | null>(
    null,
  );
  const canScan = meta.places.some((p) => p.lat == null && p.lon == null);
  const list = useRef<HTMLDivElement>(null);
  const fitted = useRef(false);
  const exactCount = exact.reduce((sum, p) => sum + p.count, 0);
  const approxCount = areas.reduce((sum, p) => sum + p.count, 0);
  const overview = group === null && areas.length > 0;
  const query = q.trim().toLowerCase();
  const subset = useMemo(() => {
    if (!group?.length) return meta.places;
    const ids = new Set(
      group.flatMap((point) => point.places.map((p) => p.id)),
    );
    return meta.places.filter((p) => ids.has(p.id));
  }, [group, meta.places]);
  const countryName =
    selected?.country ??
    (group?.length && subset.every((p) => p.country === subset[0]?.country)
      ? subset[0]?.country
      : "");
  const country = countries.get(countryName);
  const countryRows = useMemo(
    () =>
      [...countries.values()]
        .filter((c) => c.name.toLowerCase().includes(query))
        .sort(
          (a, b) => b.count - a.count || a.name.localeCompare(b.name, "de"),
        ),
    [countries, query],
  );
  const matching =
    !byCountry && query
      ? subset.filter(
          (p) =>
            p.name.toLowerCase().includes(query) ||
            p.country.toLowerCase().includes(query),
        )
      : subset;
  const [limit, more] = useState(60);
  const fitOverview = useCallback(
    (m: MapLibre) => {
      const bounds = new LngLatBounds();
      for (const point of points) bounds.extend(point.position);
      if (!bounds.isEmpty()) {
        m.fitBounds(bounds, {
          padding: { top: 40, right: 56, bottom: 72, left: 56 },
          maxZoom: points.reduce((zoom, p) => Math.min(zoom, p.zoom), 9),
          duration: 0,
        });
        fitted.current = true;
      }
    },
    [points],
  );

  function pick(p: Place) {
    setPicked(p.id);
    list.current?.scrollTo(0, 0);
    const point = points.find((pt) => pt.places.includes(p));
    if (point)
      map?.flyTo({
        center: point.position,
        zoom: point.zoom,
      });
  }
  function startReview() {
    previous.current = map
      ? { center: map.getCenter().toArray(), zoom: map.getZoom() }
      : null;
    setReview(unlocated(meta.places));
  }
  function closeReview(place?: Place) {
    setReview(undefined);
    if (place) {
      showPlaces([]);
      setPicked(place.id);
      // Für die manuelle Platzierung den zuletzt geprüften Ausschnitt behalten.
    } else if (previous.current) {
      map?.jumpTo(previous.current);
    }
    previous.current = null;
  }
  async function undoLast() {
    setUndo("running");
    try {
      const count = await request<number>("undoLocations");
      notify(
        number(count) +
          (count === 1 ? " Position entfernt." : " Positionen entfernt."),
      );
      refresh();
    } catch (e) {
      notify(String(e), true);
    } finally {
      setUndo(undefined);
    }
  }
  function showPlaces(next: MapPoint[] | null) {
    setByCountry(false);
    setGroup(next);
    setPicked(null);
    setQ("");
    more(60);
    if (next === null && map) fitOverview(map);
  }
  function openPin(members: MapPoint[]) {
    const first = members[0];
    if (members.length === 1 && first.exact) {
      showPlaces([]);
      pick(first.places[0]);
      return;
    }
    showPlaces(members);
    if (map)
      map.flyTo({
        center: first.position,
        zoom:
          members.length > 1
            ? Math.min(map.getZoom() + 2, map.getMaxZoom())
            : first.zoom,
      });
  }
  const onMarkerClick = useEffectEvent(openPin);
  const initialView = useEffectEvent((m: MapLibre) => {
    const current = points.find((pt) => pt.places.some((p) => p.id === picked));
    if (current) m.jumpTo({ center: current.position, zoom: current.zoom });
    else fitOverview(m);
  });
  const refitOverview = useEffectEvent(fitOverview);
  const mountMap = useCallback(
    (root: HTMLDivElement | null) => {
      if (!root) return;
      let m: MapLibre;
      try {
        m = new MapLibre({
          container: root,
          center: [0, 20],
          zoom: 0,
          trackResize: false,
          style:
            "https://tiles.openfreemap.org/styles/" +
            (dark ? "dark" : "positron"),
          attributionControl: false,
        });
      } catch {
        setOffline(true);
        setMap(null);
        return;
      }
      setMap(m);
      m.addControl(new NavigationControl({ showCompass: false }), "top-right");
      m.addControl(
        new AttributionControl({
          compact: false,
          customAttribution: "OpenFreeMap",
        }),
      );
      m.on("error", () => {
        if (!m.isStyleLoaded()) setOffline(true);
      });
      m.on("load", () => setOffline(false));
      m.on("style.load", () => {
        for (const layer of m.getStyle().layers) {
          if (
            layer.type !== "symbol" ||
            !layer.layout?.["text-field"] ||
            !["place", "water_name"].includes(layer["source-layer"] ?? "")
          )
            continue;
          m.setLayoutProperty(layer.id, "text-field", [
            "coalesce",
            ["get", "name:de"],
            ["get", "name"],
          ]);
          if (dark) m.setPaintProperty(layer.id, "text-color", "#c2c2c2");
        }
      });
      m.on("movestart", () => {
        fitted.current = false;
      });
      return () => {
        m.remove();
      };
    },
    [dark],
  );
  useEffect(() => {
    if (!map) return;
    initialView(map);
    const observer = new ResizeObserver(() => {
      // Keep the overview in frame, but preserve a manually chosen view.
      const refit = fitted.current;
      map.resize();
      if (refit) refitOverview(map);
    });
    observer.observe(map.getContainer());
    return () => observer.disconnect();
  }, [map]);
  useEffect(() => {
    if (map && !review)
      return showMarkers(map, points, (members) => onMarkerClick(members));
  }, [map, points, review]);
  return (
    <section className="mapPage">
      {!review && (
        <>
          <div className="mapHeading">
            <div>
              <h1>Fundstellenkarte</h1>
              <p>
                {number(exactCount + approxCount)} von {number(meta.count)}{" "}
                Stufen auf der Karte
                {areas.length > 0 && (
                  <>
                    {" "}
                    · {number(areas.length)}{" "}
                    {areas.length === 1 ? "Fundgebiet" : "Fundgebiete"}
                  </>
                )}
                {exactCount > 0 && (
                  <> · {number(exactCount)} mit gespeicherter Position</>
                )}
              </p>
            </div>
            <div className="tools">
              {meta.undoLocations > 0 && (
                <Button
                  appearance="subtle"
                  disabled={editing || !!undo}
                  icon={<ArrowUndo20Regular />}
                  onClick={() => setUndo("confirm")}
                >
                  Letzte Übernahme rückgängig
                </Button>
              )}
              {locationSuggestions && canScan && (
                <Button
                  icon={<GlobeSearch20Regular />}
                  disabled={editing || !!undo}
                  onClick={startReview}
                >
                  Fundorte automatisch erkennen
                </Button>
              )}
            </div>
          </div>
          {undo === "confirm" && (
            <Confirm
              title="Letzte Übernahme rückgängig machen?"
              text={
                "Entfernt " +
                number(meta.undoLocations) +
                (meta.undoLocations === 1
                  ? " übernommene Position."
                  : " übernommene Positionen.") +
                " Von Hand bearbeitete Positionen bleiben erhalten."
              }
              action="Rückgängig machen"
              accept={undoLast}
              cancel={() => setUndo(undefined)}
            />
          )}
        </>
      )}
      {!review && (offline || !selected) && (
        <MessageBar intent={offline ? "warning" : "info"}>
          <MessageBarBody>
            {offline
              ? "Kartenhintergrund nicht verfügbar. Koordinaten lassen sich weiterhin von Hand eintragen."
              : approxCount
                ? "Die Zahlen zeigen die Anzahl der Stufen. Blau markiert ungefähre Gebiete oder Länder, Grün gespeicherte Fundorte."
                : exactCount
                  ? "Wähle einen Punkt, um die zugehörigen Fundorte zu sehen."
                  : "Wähle rechts einen Fundort, um seine Position einzutragen."}
          </MessageBarBody>
          {overview && (
            <MessageBarActions>
              <Button size="small" onClick={() => showPlaces([])}>
                Fundorte verorten
              </Button>
            </MessageBarActions>
          )}
        </MessageBar>
      )}
      <div className={review ? "mapLayout reviewing" : "mapLayout"}>
        <div
          className="map"
          data-placing={!!selected && !review}
          ref={mountMap}
        />
        {review ? (
          <LocationReview
            places={review}
            map={map}
            offline={offline}
            notify={notify}
            close={closeReview}
            mark={mark}
            guard={guard}
            refresh={refresh}
            hasUndo={meta.undoLocations > 0}
          />
        ) : (
          <div className="mapList" ref={list}>
            {group === null && countries.size > 0 && (
              <TabList
                aria-label="Ansicht"
                selectedValue={byCountry ? "countries" : "areas"}
                onTabSelect={(_, data) => {
                  setByCountry(data.value === "countries");
                  setQ("");
                  more(60);
                }}
              >
                <Tab value="areas">
                  {areas.length ? "Fundgebiete" : "Fundorte"}
                </Tab>
                <Tab value="countries">Länder</Tab>
              </TabList>
            )}
            {group !== null &&
              (areas.length > 0 || countries.size > 0 || !!group.length) && (
                <div>
                  <Button
                    size="small"
                    appearance="subtle"
                    icon={<ArrowLeft16Regular />}
                    onClick={() => showPlaces(null)}
                  >
                    {areas.length ? "Alle Fundgebiete" : "Alle Fundorte"}
                  </Button>
                </div>
              )}
            {selected ? (
              <article className="position" key={selected.id}>
                <strong>{selected.name}</strong>
                {atlas && <PlaceAtlas place={selected} notify={notify} />}
                <PlacePosition
                  place={selected}
                  onEditing={setEditing}
                  map={map}
                  notify={notify}
                  refresh={refresh}
                />
                <PlaceResults
                  place={selected}
                  country={country}
                  related={related}
                />
              </article>
            ) : (
              country && (
                <div>
                  <PlaceResults country={country} related={related} />
                </div>
              )
            )}
            {byCountry ? (
              <>
                <SearchBox
                  aria-label="Länder durchsuchen"
                  placeholder="Land suchen"
                  value={q}
                  onChange={(_, d) => setQ(d.value)}
                />
                <div className="places scroll" key={q}>
                  <div className="areaRow areaHead">
                    <span>Land</span>
                    <span>Fundorte</span>
                    <span>Stufen</span>
                  </div>
                  {countryRows.map((row) => (
                    <button
                      key={row.name}
                      className="plain areaRow"
                      onClick={() => related(row.name, q)}
                      aria-label={
                        row.name +
                        " · " +
                        number(row.count) +
                        (row.count === 1
                          ? " Stufe anzeigen"
                          : " Stufen anzeigen")
                      }
                    >
                      <span>{row.name}</span>
                      <span>{number(row.places)}</span>
                      <strong>{number(row.count)}</strong>
                    </button>
                  ))}
                  {!countryRows.length && <p>Kein Land gefunden.</p>}
                </div>
              </>
            ) : (
              <>
                {(group !== null || query || !countries.size) && (
                  <h2>
                    {overview && !query
                      ? "Fundgebiete"
                      : group?.length === 1
                        ? group[0].name
                        : "Fundorte"}
                  </h2>
                )}
                {group?.length ? (
                  <div className="areaSummary">
                    {number(subset.length)}{" "}
                    {subset.length === 1 ? "Fundort" : "Fundorte"} ·{" "}
                    {number(group.reduce((sum, p) => sum + p.count, 0))} Stufen
                  </div>
                ) : null}
                <SearchBox
                  aria-label="Fundorte durchsuchen"
                  placeholder="Fundort suchen"
                  value={q}
                  onChange={(_, d) => {
                    setQ(d.value);
                    more(60);
                  }}
                />
                {overview && !query ? (
                  <div className="places scroll">
                    <div className="areaRow areaHead">
                      <span>Gebiet</span>
                      <span>Fundorte</span>
                      <span>Stufen</span>
                    </div>
                    {areas.map((area) => (
                      <button
                        key={area.name}
                        className="plain areaRow"
                        onClick={() => openPin([area])}
                      >
                        <span>{area.name}</span>
                        <span>{number(area.places.length)}</span>
                        <strong>{number(area.count)}</strong>
                      </button>
                    ))}
                  </div>
                ) : (
                  <div
                    className="places scroll"
                    key={q + ":" + group?.[0]?.name}
                  >
                    {matching.slice(0, limit).map((p) => (
                      <button
                        key={p.id}
                        className={
                          "plain place" + (p.id === picked ? " selected" : "")
                        }
                        onClick={() => {
                          if (group === null) setGroup([]);
                          pick(p);
                        }}
                      >
                        <span>
                          {p.name}
                          {p.lat !== null && <small>Verortet</small>}
                        </span>
                        <strong>{number(p.count)}</strong>
                      </button>
                    ))}
                    {!matching.length && <p>Kein Fundort gefunden.</p>}
                    {matching.length > limit && (
                      <Button onClick={() => more(limit + 100)}>
                        Weitere anzeigen
                      </Button>
                    )}
                  </div>
                )}
              </>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
