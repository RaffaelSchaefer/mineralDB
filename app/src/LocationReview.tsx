import { t } from "./i18n.ts";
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
  candidateType,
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
import { localities, specimens } from "./PlaceResults";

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
const kinds = Object.keys(categories) as Category[];

function Sources() {
  return (
    <Popover positioning="below-start">
      <PopoverTrigger disableButtonEnhancement>
        <Button
          size="small"
          appearance="subtle"
          icon={<Info20Regular />}
          aria-label={t("Zur Fundorterkennung", "About locality matching")}
          title={t("Zur Fundorterkennung", "About locality matching")}
        />
      </PopoverTrigger>
      <PopoverSurface
        className="locationAbout"
        aria-label={t("Zur Fundorterkennung", "About locality matching")}
      >
        <h2>{t("Lokaler Abgleich", "Offline matching")}</h2>
        <p>
          {t(
            "Die App vergleicht Namen, Länder und geografische Hinweise. Mehrere Angaben zur gleichen Abbaustelle lassen sich gemeinsam prüfen. Die Originalnamen bleiben erhalten.",
            "The app compares names, countries and geographic clues. You can review multiple entries for the same mining site together. The original names are kept.",
          )}
        </p>
        <p>
          {t(
            "Die Ortsdaten sind ein Auszug vom 21.12.2026. Kleine Fundstellen können fehlen. Die Grundkarte wird wie gewohnt online geladen.",
            "The gazetteer is an extract from December 21, 2026. Some small sites may be missing. The base map still loads online.",
          )}
        </p>
        <small>
          Wikidata (CC0), GeoNames (CC BY 4.0), ©{" "}
          {t("OpenStreetMap-Mitwirkende", "OpenStreetMap contributors")} (ODbL
          1.0,{" "}
          {t(
            "ausgewählte Steinbrüche in Mitteleuropa",
            "selected quarries in Central Europe",
          )}
          ), Natural Earth.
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
          <h1>
            {t(
              "Fundorte automatisch erkennen",
              "Match localities automatically",
            )}
          </h1>
          <Button onClick={() => close()}>{t("Abbrechen", "Cancel")}</Button>
        </div>
        <div className="scanProgress">
          {error ? (
            <>
              <p role="alert">{error}</p>
              <Button onClick={retry}>
                {t("Erneut versuchen", "Try again")}
              </Button>
            </>
          ) : (
            <>
              <Spinner
                size="small"
                label={
                  done === undefined
                    ? t(
                        "Ortsverzeichnis wird geladen …",
                        "Loading the gazetteer…",
                      )
                    : t("Fundorte werden abgeglichen …", "Matching localities…")
                }
              />
              <ProgressBar
                aria-label={t("Fortschritt", "Progress")}
                value={done}
                max={places.length}
              />
              <p>
                {number(done ?? 0)} {t("von", "of")} {localities(places.length)}{" "}
                {t("geprüft", "checked")}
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
  const direct = counts.mine + counts.locality;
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
      const saved = localities(result.saved);
      const affected = specimens(result.specimens);
      const skipped =
        result.skipped === 1
          ? t(
              " Ein inzwischen geänderter oder fehlender Fundort wurde übersprungen.",
              " Skipped 1 changed or missing locality.",
            )
          : result.skipped
            ? t(
                ` ${number(result.skipped)} inzwischen geänderte oder fehlende Fundorte übersprungen.`,
                ` Skipped ${number(result.skipped)} changed or missing localities.`,
              )
            : "";
      notify(
        t(
          `${saved} für ${affected} verortet.`,
          `Mapped ${saved} for ${affected}.`,
        ) + skipped,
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
            <h1>
              {t(
                "Fundorte automatisch erkennen",
                "Match localities automatically",
              )}
            </h1>
            <Sources />
          </div>
          <output>
            {localities(rows.length)} {t("geprüft", "checked")} ·{" "}
            {number(direct)}{" "}
            {direct === 1
              ? t("direkter Vorschlag", "direct match")
              : t("direkte Vorschläge", "direct matches")}
          </output>
        </div>
        <Button
          icon={<ArrowLeft16Regular />}
          disabled={saving}
          onClick={() => leave()}
        >
          {t("Zur Karte", "Back to map")}
        </Button>
      </div>
      {offline && (
        <output className="reviewOffline">
          {t("Kartenhintergrund nicht verfügbar", "Base map unavailable")}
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
          aria-label={t("Trefferart", "Match type")}
          value={filter}
          onChange={(_, d) => change(d.value as Filter)}
        >
          {kinds.map((k) => (
            <option key={k} value={k}>
              {categories[k]()} · {localities(counts[k])}
            </option>
          ))}
          <option value="selected">
            {t("Meine Auswahl", "My selection")} ({number(n)})
          </option>
        </Select>
        <SearchBox
          dismiss={{ "aria-label": t("Suche löschen", "Clear search") }}
          aria-label={t("Vorschläge durchsuchen", "Search suggestions")}
          placeholder={t(
            "Fundort oder Land suchen",
            "Search by locality or country",
          )}
          value={query}
          onChange={(_, d) => change(filter, d.value)}
        />
        <div className="locationLine reviewColumn">
          {mine && groups.length ? (
            <Checkbox
              label={
                groups.length === 1
                  ? t("Abbaustelle auswählen", "Select mining site")
                  : t(
                      `Alle ${number(groups.length)} Abbaustellen`,
                      `All ${number(groups.length)} mining sites`,
                    )
              }
              checked={checked(visible, selected)}
              onChange={(_, d) =>
                select(selectMines(selected, visible, !!d.checked))
              }
            />
          ) : (
            <span>{localities(visible.length)}</span>
          )}
          <span>{t("Stufen", "Specimens")}</span>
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
                    aria-label={t(title + " auswählen", "Select " + title)}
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
                      <Checkmark16Regular
                        aria-label={t("Ausgewählt", "Selected")}
                      />
                    )}
                    {title}
                    {isMine ? (
                      <small>
                        {[
                          place.country,
                          count > 1
                            ? localities(count)
                            : place.name.split(/[,;]/)[1]?.trim(),
                        ]
                          .filter(Boolean)
                          .join(" · ")}
                      </small>
                    ) : (
                      match && (
                        <small>
                          {(chosen ?? match.point).name} ·{" "}
                          {candidateType(chosen ?? match.point)}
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
                ? t(
                    "Keine passenden Fundorte gefunden.",
                    "No matching localities found.",
                  )
                : filter === "selected"
                  ? t(
                      "Noch keine Position ausgewählt.",
                      "No position selected yet.",
                    )
                  : t(
                      "Keine Fundorte in dieser Gruppe.",
                      "No localities in this group.",
                    )}
            </p>
          )}
          {limit < groups.length && (
            <Button onClick={() => more(limit + 100)}>
              {t("Weitere anzeigen", "Show more")}
            </Button>
          )}
        </div>
        <div className="reviewFooter">
          {n > 0 ? (
            <>
              <div className="locationLine">
                <Link
                  onClick={() => change("selected")}
                  title={t("Auswahl anzeigen", "Show selection")}
                >
                  {localities(n)} · {specimens(total)}
                </Link>
                <Button
                  appearance="subtle"
                  size="small"
                  title={t("Auswahl leeren", "Clear selection")}
                  aria-label={t("Auswahl leeren", "Clear selection")}
                  icon={<Dismiss16Regular />}
                  onClick={() => select(new Map())}
                />
              </div>
              <Button appearance="primary" onClick={() => setConfirm(true)}>
                {saving
                  ? t("Wird gespeichert …", "Saving…")
                  : t("Auswahl übernehmen", "Apply selection")}
              </Button>
            </>
          ) : (
            <p>
              {mine
                ? t(
                    "Wähle die Abbaustellen aus, deren Position du übernehmen möchtest.",
                    "Select the mining sites whose positions you want to save.",
                  )
                : filter === "review" || filter === "locality"
                  ? t(
                      "Prüfe jede Position einzeln in der Vorschau.",
                      "Check each position in the preview.",
                    )
                  : t(
                      "Nur bestätigte Positionen werden gespeichert.",
                      "Only confirmed positions will be saved.",
                    )}
            </p>
          )}
        </div>
      </div>
      {confirm && (
        <Confirm
          title={t(`${localities(n)} verorten?`, `Map ${localities(n)}?`)}
          text={
            t(
              `Die Auswahl gilt für ${specimens(total)}. `,
              `This selection applies to ${specimens(total)}. `,
            ) +
            (mines < n
              ? t(
                  `Davon hast du ${localities(n - mines)} einzeln ausgewählt. `,
                  `You selected ${localities(n - mines)} individually. `,
                )
              : "") +
            t(
              "Bereits gespeicherte Positionen bleiben erhalten.",
              "Previously saved positions will be kept.",
            ) +
            (hasUndo
              ? t(
                  " Danach lässt sich nur diese neue Übernahme rückgängig machen.",
                  " After saving, you can only undo this new batch.",
                )
              : "")
          }
          action={
            n === 1
              ? t("Position speichern", "Save position")
              : t("Positionen speichern", "Save positions")
          }
          accept={apply}
          cancel={() => setConfirm(false)}
        />
      )}
    </>
  );
}
