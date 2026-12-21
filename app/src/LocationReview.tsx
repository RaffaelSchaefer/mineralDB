import { useEffect, useMemo, useState } from "react";
import {
  Button,
  Checkbox,
  Link,
  Popover,
  PopoverSurface,
  PopoverTrigger,
  ProgressBar,
  SearchBox,
  Select,
  Spinner,
} from "@fluentui/react-components";
import {
  ArrowLeft16Regular,
  Info20Regular,
  Checkmark16Regular,
  Dismiss16Regular,
} from "@fluentui/react-icons";
import type { Map as MapLibre } from "maplibre-gl";
import { number, request, type Notice, type Place } from "./api";
import {
  categories,
  checked,
  groupResults,
  prepareSelection,
  selectMines,
  tally,
  type Category,
  type Filter,
  type Result,
  type Selection,
} from "./locationSelection";
import { Confirm } from "./shared";
import { useLocationScan } from "./useLocationScan";
import { LocationPreview } from "./LocationPreview";

type Props = {
  places: Place[];
  map: MapLibre | null;
  offline: boolean;
  hasUndo: boolean;
  mark: (dirty: boolean) => void;
  guard: (action: () => void) => void;
  close: (place?: Place) => void;
  refresh: () => void;
  notify: Notice;
};
type Outcome = { saved: number; specimens: number; skipped: number };
const placeCount = (n: number) =>
  number(n) + (n === 1 ? " Fundort" : " Fundorte");
const specimens = (n: number) => number(n) + (n === 1 ? " Stufe" : " Stufen");
const kinds = Object.keys(categories) as Category[];

function Sources() {
  return (
    <Popover positioning="below-start">
      <PopoverTrigger disableButtonEnhancement>
        <Button
          size="small"
          appearance="subtle"
          icon={<Info20Regular />}
          aria-label="Zur Fundorterkennung"
          title="Zur Fundorterkennung"
        />
      </PopoverTrigger>
      <PopoverSurface
        className="locationAbout"
        aria-label="Zur Fundorterkennung"
      >
        <h2>Lokaler Abgleich</h2>
        <p>
          Die App vergleicht Namen, Länder und geografische Hinweise. Mehrere
          Angaben zur gleichen Abbaustelle lassen sich gemeinsam prüfen. Die
          Originalnamen bleiben erhalten.
        </p>
        <p>
          Die Ortsdaten sind ein Auszug vom 21.12.2026. Kleine Fundstellen
          können fehlen. Die Grundkarte wird wie gewohnt online geladen.
        </p>
        <small>
          Wikidata (CC0), GeoNames (CC BY 4.0), © OpenStreetMap-Mitwirkende
          (ODbL 1.0, ausgewählte Steinbrüche in Mitteleuropa), Natural Earth.
        </small>
      </PopoverSurface>
    </Popover>
  );
}

export function LocationReview(props: Props) {
  const { places, close } = props;
  const { rows, done, error, retry } = useLocationScan(places);
  if (!rows)
    return (
      <>
        <div className="mapHeading">
          <h1>Fundorte automatisch erkennen</h1>
          <Button onClick={() => close()}>Abbrechen</Button>
        </div>
        <div className="scanProgress">
          {error ? (
            <>
              <p role="alert">{error}</p>
              <Button onClick={retry}>Erneut versuchen</Button>
            </>
          ) : (
            <>
              <Spinner
                size="small"
                label={
                  done === undefined
                    ? "Ortsverzeichnis wird geladen …"
                    : "Fundorte werden abgeglichen …"
                }
              />
              <ProgressBar
                aria-label="Fortschritt"
                value={done}
                max={places.length}
              />
              <p>
                {number(done ?? 0)} von {placeCount(places.length)} geprüft
              </p>
            </>
          )}
        </div>
      </>
    );
  return <Results {...props} rows={rows} />;
}

function Results({
  rows,
  map,
  offline,
  hasUndo,
  mark,
  guard,
  close,
  refresh,
  notify,
}: Props & { rows: Result[] }) {
  const counts = useMemo(() => tally(rows), [rows]);
  const [filter, setFilter] = useState<Filter>(
    () => kinds.find((k) => counts[k]) ?? "missing",
  );
  const [query, search] = useState("");
  const [picked, pick] = useState<number>();
  const [limit, more] = useState(60);
  const [selected, select] = useState<Selection>(() => new Map());
  const [confirm, setConfirm] = useState(false);
  const [saving, setSaving] = useState(false);
  const groups = useMemo(
    () => groupResults(rows, filter, query, selected),
    [rows, filter, query, selected],
  );
  const mine = filter === "mine";
  const visible = groups.flatMap((g) => g.rows);
  const current =
    groups.find((g) => g.rows[0].place.id === picked) ?? groups[0];
  const {
    locations,
    specimens: total,
    mines,
  } = useMemo(() => prepareSelection(rows, selected), [rows, selected]);
  const n = locations.length;
  const dirty = n > 0;
  useEffect(() => {
    mark(dirty);
    return () => mark(false);
  }, [dirty, mark]);

  function change(next: Filter, text = "") {
    setFilter(next);
    search(text);
    pick(undefined);
    more(60);
  }
  function leave(place?: Place) {
    guard(() => close(place));
  }
  async function apply() {
    if (saving || !n) return;
    setSaving(true);
    setConfirm(false);
    try {
      const result = await request<Outcome>("applyLocations", { locations });
      notify(
        placeCount(result.saved) +
          " für " +
          specimens(result.specimens) +
          " verortet." +
          (result.skipped
            ? " " +
              number(result.skipped) +
              " inzwischen geänderte oder fehlende Fundorte übersprungen."
            : ""),
      );
      refresh();
      close();
    } catch (e) {
      notify(String(e), true);
      setSaving(false);
    }
  }
  return (
    <>
      <div className="mapHeading">
        <div>
          <div className="tools">
            <h1>Fundorte automatisch erkennen</h1>
            <Sources />
          </div>
          <output>
            {placeCount(rows.length)} geprüft ·{" "}
            {number(counts.mine + counts.locality)} direkte Vorschläge
          </output>
        </div>
        <Button
          icon={<ArrowLeft16Regular />}
          disabled={saving}
          onClick={() => leave()}
        >
          Zur Karte
        </Button>
      </div>
      {offline && (
        <output className="reviewOffline">
          Kartenhintergrund nicht verfügbar
        </output>
      )}
      {current && (
        <LocationPreview
          key={filter + ":" + current.rows[0].place.id}
          group={current}
          map={map}
          selected={selected}
          select={select}
          manual={leave}
          notify={notify}
        />
      )}
      <div className="reviewList" aria-busy={saving} inert={saving}>
        <Select
          aria-label="Trefferart"
          value={filter}
          onChange={(_, d) => change(d.value as Filter)}
        >
          {kinds.map((k) => (
            <option key={k} value={k}>
              {categories[k]} · {placeCount(counts[k])}
            </option>
          ))}
          <option value="selected">Meine Auswahl ({number(n)})</option>
        </Select>
        <SearchBox
          aria-label="Vorschläge durchsuchen"
          placeholder="Fundort oder Land suchen"
          value={query}
          onChange={(_, d) => change(filter, d.value)}
        />
        <div className="locationLine reviewColumn">
          {mine && groups.length ? (
            <Checkbox
              label={
                groups.length === 1
                  ? "Abbaustelle auswählen"
                  : "Alle " + number(groups.length) + " Abbaustellen"
              }
              checked={checked(visible, selected)}
              onChange={(_, d) =>
                select(selectMines(selected, visible, !!d.checked))
              }
            />
          ) : (
            <span>{placeCount(visible.length)}</span>
          )}
          <span>Stufen</span>
        </div>
        <div className="scroll reviewRows" key={filter + ":" + query}>
          {groups.slice(0, limit).map((group) => {
            const { place, match } = group.rows[0];
            const isMine = match?.kind === "mine";
            const title = isMine ? match.point.name : place.name;
            const count = group.rows.length;
            const chosen = selected.get(place.id);
            return (
              <div
                key={place.id}
                className={"reviewRow" + (group === current ? " current" : "")}
              >
                {isMine && (
                  <Checkbox
                    aria-label={title + " auswählen"}
                    checked={checked(group.rows, selected)}
                    onChange={(_, d) => {
                      pick(place.id);
                      select(selectMines(selected, group.rows, !!d.checked));
                    }}
                  />
                )}
                <button
                  type="button"
                  className="plain"
                  aria-pressed={group === current}
                  onClick={() => pick(place.id)}
                >
                  <span>
                    {chosen && !isMine && (
                      <Checkmark16Regular aria-label="Ausgewählt" />
                    )}
                    {title}
                    {isMine ? (
                      <small>
                        {[
                          place.country,
                          count > 1
                            ? placeCount(count)
                            : place.name.split(/[,;]/)[1]?.trim(),
                        ]
                          .filter(Boolean)
                          .join(" · ")}
                      </small>
                    ) : (
                      match && (
                        <small>
                          {(chosen ?? match.point).name} ·{" "}
                          {(chosen ?? match.point).type}
                        </small>
                      )
                    )}
                  </span>
                  <strong>{number(group.count)}</strong>
                </button>
              </div>
            );
          })}
          {!groups.length && (
            <p>
              {query
                ? "Keine passenden Fundorte gefunden."
                : filter === "selected"
                  ? "Noch keine Position ausgewählt."
                  : "Keine Fundorte in dieser Gruppe."}
            </p>
          )}
          {limit < groups.length && (
            <Button onClick={() => more(limit + 100)}>Weitere anzeigen</Button>
          )}
        </div>
        <div className="reviewFooter">
          {n > 0 ? (
            <>
              <div className="locationLine">
                <Link
                  onClick={() => change("selected")}
                  title="Auswahl anzeigen"
                >
                  {placeCount(n)} · {specimens(total)}
                </Link>
                <Button
                  appearance="subtle"
                  size="small"
                  title="Auswahl leeren"
                  aria-label="Auswahl leeren"
                  icon={<Dismiss16Regular />}
                  onClick={() => select(new Map())}
                />
              </div>
              <Button appearance="primary" onClick={() => setConfirm(true)}>
                {saving ? "Wird gespeichert …" : "Auswahl übernehmen"}
              </Button>
            </>
          ) : (
            <p>
              {mine
                ? "Wähle die Abbaustellen aus, deren Position du übernehmen möchtest."
                : filter === "review" || filter === "locality"
                  ? "Prüfe jede Position einzeln in der Vorschau."
                  : "Nur bestätigte Positionen werden gespeichert."}
            </p>
          )}
        </div>
      </div>
      {confirm && (
        <Confirm
          title={placeCount(n) + " verorten?"}
          text={
            "Die Auswahl gilt für " +
            specimens(total) +
            ". " +
            (mines < n
              ? "Davon hast du " +
                placeCount(n - mines) +
                " einzeln ausgewählt. "
              : "") +
            "Bereits gespeicherte Positionen bleiben erhalten." +
            (hasUndo
              ? " Danach lässt sich nur diese neue Übernahme rückgängig machen."
              : "")
          }
          action={n === 1 ? "Position speichern" : "Positionen speichern"}
          accept={apply}
          cancel={() => setConfirm(false)}
        />
      )}
    </>
  );
}
