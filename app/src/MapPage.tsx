import { language, locale, t } from "./i18n.ts";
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
import {
  localities,
  PlaceResults,
  showSpecimens,
  specimens,
} from "./PlaceResults";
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
  const lang = language();
  const sortLocale = locale();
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
          (a, b) =>
            b.count - a.count || a.name.localeCompare(b.name, sortLocale),
        ),
    [countries, query, sortLocale],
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
          (count === 1
            ? t(" Position entfernt.", " position removed.")
            : t(" Positionen entfernt.", " positions removed.")),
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
          locale: {
            "Map.Title": t("Fundstellenkarte", "Locality map"),
            "Marker.Title": t("Kartenmarkierung", "Map marker"),
            "NavigationControl.ZoomIn": t("Vergrößern", "Zoom in"),
            "NavigationControl.ZoomOut": t("Verkleinern", "Zoom out"),
            "AttributionControl.ToggleAttribution": t(
              "Quellen ein- oder ausblenden",
              "Toggle attribution",
            ),
            "AttributionControl.MapFeedback": t(
              "Rückmeldung zur Karte",
              "Map feedback",
            ),
          },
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
            ["get", "name:" + lang],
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
    [dark, lang],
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
              <h1>{t("Fundstellenkarte", "Locality map")}</h1>
              <p>
                {number(exactCount + approxCount)} {t("von", "of")}{" "}
                {specimens(meta.count)} {t("auf der Karte", "on the map")}
                {areas.length > 0 && (
                  <>
                    {" "}
                    · {number(areas.length)}{" "}
                    {areas.length === 1
                      ? t("Fundgebiet", "area")
                      : t("Fundgebiete", "areas")}
                  </>
                )}
                {exactCount > 0 && (
                  <>
                    {" "}
                    · {number(exactCount)}{" "}
                    {t("mit gespeicherter Position", "with a saved position")}
                  </>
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
                  {t("Letzte Übernahme rückgängig", "Undo last batch")}
                </Button>
              )}
              {locationSuggestions && canScan && (
                <Button
                  icon={<GlobeSearch20Regular />}
                  disabled={editing || !!undo}
                  onClick={startReview}
                >
                  {t(
                    "Fundorte automatisch erkennen",
                    "Match localities automatically",
                  )}
                </Button>
              )}
            </div>
          </div>
          {undo === "confirm" && (
            <Confirm
              title={t(
                "Letzte Übernahme rückgängig machen?",
                "Undo the last batch?",
              )}
              text={
                (meta.undoLocations === 1
                  ? t(
                      "Entfernt 1 übernommene Position.",
                      "This removes 1 matched position.",
                    )
                  : t(
                      `Entfernt ${number(meta.undoLocations)} übernommene Positionen.`,
                      `This removes ${number(meta.undoLocations)} matched positions.`,
                    )) +
                t(
                  " Von Hand bearbeitete Positionen bleiben erhalten.",
                  " Manually edited positions will be kept.",
                )
              }
              action={t("Rückgängig machen", "Undo")}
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
              ? t(
                  "Kartenhintergrund nicht verfügbar. Koordinaten lassen sich weiterhin von Hand eintragen.",
                  "The base map is unavailable. You can still enter coordinates manually.",
                )
              : approxCount
                ? t(
                    "Die Zahlen zeigen die Anzahl der Stufen. Blau markiert ungefähre Gebiete oder Länder, Grün gespeicherte Fundorte.",
                    "The numbers show specimen counts. Blue marks approximate areas or countries, green marks saved localities.",
                  )
                : exactCount
                  ? t(
                      "Wähle einen Punkt, um die zugehörigen Fundorte zu sehen.",
                      "Select a marker to see its localities.",
                    )
                  : t(
                      "Wähle rechts einen Fundort, um seine Position einzutragen.",
                      "Choose a locality on the right to set its position.",
                    )}
          </MessageBarBody>
          {overview && (
            <MessageBarActions>
              <Button size="small" onClick={() => showPlaces([])}>
                {t("Fundorte verorten", "Set positions")}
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
                aria-label={t("Ansicht", "View")}
                selectedValue={byCountry ? "countries" : "areas"}
                onTabSelect={(_, data) => {
                  setByCountry(data.value === "countries");
                  setQ("");
                  more(60);
                }}
              >
                <Tab value="areas">
                  {areas.length
                    ? t("Fundgebiete", "Areas")
                    : t("Fundorte", "Localities")}
                </Tab>
                <Tab value="countries">{t("Länder", "Countries")}</Tab>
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
                    {areas.length
                      ? t("Alle Fundgebiete", "All areas")
                      : t("Alle Fundorte", "All localities")}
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
                  dismiss={{ "aria-label": t("Suche löschen", "Clear search") }}
                  aria-label={t("Länder durchsuchen", "Search countries")}
                  placeholder={t("Land suchen", "Search for a country")}
                  value={q}
                  onChange={(_, d) => setQ(d.value)}
                />
                <div className="places scroll" key={q}>
                  <div className="areaRow areaHead">
                    <span>{t("Land", "Country")}</span>
                    <span>{t("Fundorte", "Localities")}</span>
                    <span>{t("Stufen", "Specimens")}</span>
                  </div>
                  {countryRows.map((row) => (
                    <button
                      key={row.name}
                      className="plain areaRow"
                      onClick={() => related(row.name, q)}
                      aria-label={row.name + " · " + showSpecimens(row.count)}
                    >
                      <span>{row.name}</span>
                      <span>{number(row.places)}</span>
                      <strong>{number(row.count)}</strong>
                    </button>
                  ))}
                  {!countryRows.length && (
                    <p>{t("Kein Land gefunden.", "No countries found.")}</p>
                  )}
                </div>
              </>
            ) : (
              <>
                {(group !== null || query || !countries.size) && (
                  <h2>
                    {overview && !query
                      ? t("Fundgebiete", "Areas")
                      : group?.length === 1
                        ? group[0].name
                        : t("Fundorte", "Localities")}
                  </h2>
                )}
                {group?.length ? (
                  <div className="areaSummary">
                    {localities(subset.length)} ·{" "}
                    {specimens(group.reduce((sum, p) => sum + p.count, 0))}
                  </div>
                ) : null}
                <SearchBox
                  dismiss={{ "aria-label": t("Suche löschen", "Clear search") }}
                  aria-label={t("Fundorte durchsuchen", "Search localities")}
                  placeholder={t("Fundort suchen", "Search for a locality")}
                  value={q}
                  onChange={(_, d) => {
                    setQ(d.value);
                    more(60);
                  }}
                />
                {overview && !query ? (
                  <div className="places scroll">
                    <div className="areaRow areaHead">
                      <span>{t("Gebiet", "Area")}</span>
                      <span>{t("Fundorte", "Localities")}</span>
                      <span>{t("Stufen", "Specimens")}</span>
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
                          {p.lat !== null && (
                            <small>{t("Verortet", "Mapped")}</small>
                          )}
                        </span>
                        <strong>{number(p.count)}</strong>
                      </button>
                    ))}
                    {!matching.length && (
                      <p>
                        {t("Kein Fundort gefunden.", "No localities found.")}
                      </p>
                    )}
                    {matching.length > limit && (
                      <Button onClick={() => more(limit + 100)}>
                        {t("Weitere anzeigen", "Show more")}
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
