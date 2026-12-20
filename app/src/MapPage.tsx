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
  Field,
  Input,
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
  Marker,
  AttributionControl,
  LngLatBounds,
  setWorkerUrl,
} from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import worker from "maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url";
import { number, request, type Meta, type Notice, type Place } from "./api";
import { ArrowLeft16Regular } from "@fluentui/react-icons";
import { mapPoints, type MapPoint } from "./mapPoints";
import type { Country } from "./countries";
import { showMarkers } from "./mapMarkers";
import { Confirm } from "./shared";
setWorkerUrl(new URL(worker, document.baseURI).href);
type Props = {
  meta: Meta;
  focus: number | null;
  dark: boolean;
  notify: Notice;
  refresh: () => void;
  countries: Map<string, Country>;
  countryQuery?: string;
  related: (target: Place | string, countryQuery?: string) => void;
};
function parse(s: string) {
  return s.trim() ? Number(s.replace(",", ".")) : NaN;
}
export default function MapPage({
  meta,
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
  const [confirm, setConfirm] = useState(false);
  const selected = meta.places.find((p) => p.id === picked);
  const [lat, setLat] = useState(String(selected?.lat ?? ""));
  const [lon, setLon] = useState(String(selected?.lon ?? ""));
  const valid = Math.abs(parse(lat)) <= 90 && Math.abs(parse(lon)) <= 180;
  const root = useRef<HTMLDivElement>(null);
  const map = useRef<MapLibre | null>(null);
  const fitted = useRef(false);
  const exactCount = exact.reduce((sum, p) => sum + p.count, 0);
  const approxCount = areas.reduce((sum, p) => sum + p.count, 0);
  const overview = group === null && areas.length > 0;
  const query = q.trim().toLowerCase();
  const subset = useMemo(
    () =>
      group?.length
        ? group
            .flatMap((point) => point.places)
            .sort((a, b) => b.count - a.count)
        : meta.places,
    [group, meta.places],
  );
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
    setLat(String(p.lat ?? ""));
    setLon(String(p.lon ?? ""));
    const point = points.find((pt) => pt.places.includes(p));
    if (point)
      map.current?.flyTo({
        center: point.position,
        zoom: point.zoom,
      });
  }
  function showPlaces(next: MapPoint[] | null) {
    setByCountry(false);
    setGroup(next);
    setPicked(null);
    setQ("");
    more(60);
    if (next === null && map.current) fitOverview(map.current);
  }
  function openPin(members: MapPoint[]) {
    const first = members[0];
    if (members.length === 1 && first.exact) {
      showPlaces([]);
      pick(first.places[0]);
      return;
    }
    showPlaces(members);
    const m = map.current;
    if (m)
      m.flyTo({
        center: first.position,
        zoom:
          members.length > 1
            ? Math.min(m.getZoom() + 2, m.getMaxZoom())
            : first.zoom,
      });
  }
  const onMarkerClick = useEffectEvent(openPin);
  const onMapError = useEffectEvent(() => {
    if (!map.current?.isStyleLoaded()) setOffline(true);
  });
  useEffect(() => {
    if (!root.current) return;
    let m: MapLibre;
    try {
      m = new MapLibre({
        container: root.current,
        center: [0, 20],
        zoom: 0,
        trackResize: false,
        style:
          "https://tiles.openfreemap.org/styles/" +
          (dark ? "dark" : "positron"),
        attributionControl: false,
      });
    } catch {
      onMapError();
      return;
    }
    map.current = m;
    m.addControl(new NavigationControl({ showCompass: false }), "top-right");
    m.addControl(
      new AttributionControl({
        compact: false,
        customAttribution: "OpenFreeMap",
      }),
    );
    m.on("error", () => onMapError());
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
    m.on("click", (e) => {
      setLat(e.lngLat.lat.toFixed(6));
      setLon(e.lngLat.wrap().lng.toFixed(6));
    });
    m.on("movestart", () => {
      fitted.current = false;
    });
    const current = points.find((pt) => pt.places.some((p) => p.id === focus));
    if (current) m.jumpTo({ center: current.position, zoom: current.zoom });
    else fitOverview(m);
    const removeMarkers = showMarkers(m, points, (members) =>
      onMarkerClick(members),
    );
    const observer = new ResizeObserver(() => {
      // Keep the overview in frame, but preserve a manually chosen view.
      const refit = fitted.current;
      m.resize();
      if (refit) fitOverview(m);
    });
    observer.observe(root.current);
    return () => {
      observer.disconnect();
      removeMarkers();
      m.remove();
      map.current = null;
    };
  }, [dark, points, focus, fitOverview]);
  useEffect(() => {
    if (!map.current || !selected || !valid) return;
    if (selected.lat === parse(lat) && selected.lon === parse(lon)) return;
    const marker = new Marker({ color: "#c14900" })
      .setLngLat([parse(lon), parse(lat)])
      .addTo(map.current);
    return () => {
      marker.remove();
    };
  }, [lon, lat, valid, selected, dark]);
  async function save(clear = false) {
    if (!selected) return;
    setConfirm(false);
    try {
      await request("locate", {
        id: selected.id,
        lat: clear ? null : parse(lat),
        lon: clear ? null : parse(lon),
      });
      notify(
        clear
          ? "Position entfernt."
          : "Position für " + number(selected.count) + " Stufen gespeichert.",
      );
      refresh();
    } catch (e) {
      notify(String(e), true);
    }
  }
  return (
    <section className="mapPage">
      <h1>Fundstellenkarte</h1>
      <p>
        {number(exactCount + approxCount)} von {number(meta.count)} Stufen auf
        der Karte
        {areas.length > 0 && (
          <>
            {" "}
            · {number(areas.length)}{" "}
            {areas.length === 1 ? "Fundgebiet" : "Fundgebiete"}
          </>
        )}
        {exactCount > 0 && <> · {number(exactCount)} genau verortet</>}
      </p>
      <MessageBar intent={offline ? "warning" : "info"}>
        <MessageBarBody>
          {offline
            ? "Kartenhintergrund nicht verfügbar. Koordinaten lassen sich weiterhin von Hand eintragen."
            : selected
              ? "Klicke auf die Karte oder trage die Koordinaten für den ausgewählten Fundort ein."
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
      <div className="mapLayout">
        <div className="map" ref={root} />
        <div className="mapList">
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
          {selected && (
            <article className="position">
              <strong>{selected.name}</strong>
              <div className="coord">
                <Field label="Breitengrad">
                  <Input
                    value={lat}
                    onChange={(_, d) => setLat(d.value)}
                    placeholder="−90 … 90"
                  />
                </Field>
                <Field label="Längengrad">
                  <Input
                    value={lon}
                    onChange={(_, d) => setLon(d.value)}
                    placeholder="−180 … 180"
                  />
                </Field>
              </div>
              <div className="tools">
                <Button
                  size="small"
                  appearance="primary"
                  disabled={!valid}
                  onClick={() => save()}
                >
                  Position speichern
                </Button>
                {selected.lat != null && (
                  <Button size="small" onClick={() => setConfirm(true)}>
                    Entfernen
                  </Button>
                )}
              </div>
              <Button size="small" onClick={() => related(selected)}>
                Fundort · {number(selected.count)}{" "}
                {selected.count === 1 ? "Stufe" : "Stufen"} anzeigen
              </Button>
            </article>
          )}
          {country && (
            <Button
              className="countryAction"
              onClick={() => related(country.name)}
            >
              {country.name} · {number(country.count)}{" "}
              {country.count === 1 ? "Stufe" : "Stufen"} anzeigen
            </Button>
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
                      (row.count === 1 ? " Stufe anzeigen" : " Stufen anzeigen")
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
                <div className="places scroll" key={q + ":" + group?.[0]?.name}>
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
      </div>
      {confirm && (
        <Confirm
          title="Position entfernen?"
          text="Die Fundortangabe bleibt für alle zugehörigen Stufen erhalten."
          action="Position entfernen"
          accept={() => save(true)}
          cancel={() => setConfirm(false)}
        />
      )}
    </section>
  );
}
