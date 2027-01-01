import {
  lazy,
  Suspense,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type RefObject,
} from "react";
import {
  Button,
  Checkbox,
  Menu,
  MenuItem,
  MenuList,
  MenuPopover,
  MenuTrigger,
  Spinner,
  Card,
  CardPreview,
} from "@fluentui/react-components";
import {
  Add20Regular,
  ArrowExportLtr20Regular,
  ArrowUp16Regular,
  ArrowDown16Regular,
  ChevronRight20Regular,
  Code20Regular,
  Image16Regular,
  Link16Regular,
  ImageMultipleRegular,
  BookOpen20Regular,
  Delete20Regular,
  MoreHorizontal16Regular,
  Tag20Regular,
} from "@fluentui/react-icons";
import {
  initial,
  number,
  useQuery,
  type Detail,
  type Features,
  type Filter,
  type Row,
  type Meta,
  type Notice,
} from "./api";
import { PhotoActions, PhotoViewer } from "./PhotoTools";
import { Acquisition, exportXlsx, Photo } from "./shared";
import { t } from "./i18n.ts";
import {
  canRank,
  conditions,
  customKey,
  isCustom,
  removeLast,
  type Search,
} from "./search";
import { SearchControls } from "./SearchControls";
import { createHighlights } from "./Highlight";
import { collectionColumns } from "./collectionColumns";
import { ColumnPicker } from "./ColumnPicker";
import { formatCustomValue } from "./customFields";
import { listOrder } from "./navigation";

const HtmlExport = lazy(() => import("./HtmlExport"));

function sortLabel(label: string) {
  return t(`Nach ${label} sortieren`, `Sort by ${label.toLowerCase()}`);
}

function specimenLabel(count: number) {
  return count === 1 ? t("Stufe", "specimen") : t("Stufen", "specimens");
}

export function useResults(
  f: Filter,
  version: number,
  enabled: boolean,
  revision: number,
) {
  const query = useMemo(() => conditions(f), [f]);
  return useQuery<number[]>(
    "find",
    enabled
      ? {
          filter: {
            ...query,
            sort: f.sort,
            desc: f.desc,
            photos: f.photos,
          },
        }
      : null,
    version,
    f.q ? 125 : 0,
    revision,
  );
}

type Props = {
  results: ReturnType<typeof useResults>;
  selection?: ReadonlySet<number>;
  setSelection: (selection: ReadonlySet<number>) => void;
  labels: () => void;
  features: Features;
  anchor?: number;
  meta: Meta;
  filter: Filter;
  change: (f: Filter) => void;
  open: (id: number) => void;
  add: () => void;
  notify: Notice;
  refresh: () => void;
  refreshInPlace: () => void;
  collection: () => void;
  startTutorial: () => void;
  showTrash: () => void;
  size: number;
  scrollRef: RefObject<number>;
};
export default function Collection({
  meta,
  results: { data: ids, error },
  selection = new Set<number>(),
  setSelection,
  labels,
  features,
  anchor,
  filter: f,
  change,
  open,
  add,
  notify,
  refresh,
  refreshInPlace,
  collection,
  startTutorial,
  showTrash,
  size,
  scrollRef,
}: Props) {
  const [exporting, setExporting] = useState(false);
  const [htmlIds, setHtmlIds] = useState<number[]>();
  const list = useRef<HTMLDivElement>(null);
  const left = useRef(0);
  const focusSort = useRef(false);
  const [zoom, setZoom] = useState<Row>();
  const viewer = useQuery<Detail>("detail", zoom ? { id: zoom.id } : null);
  const [view, setView] = useState({
    top: 0,
    width: 1000,
    height: 800,
  });
  const query = useMemo(() => conditions(f), [f]);
  const highlights = useMemo(() => createHighlights(query), [query]);
  const ranked = canRank(query);
  const total = f.photos ? meta.photos : meta.count;
  const update = (patch: Partial<Filter>) => {
    scrollRef.current = 0;
    if (list.current) list.current.scrollTop = 0;
    setView((v) => ({ ...v, top: 0 }));
    change({ ...f, ...patch });
  };
  function search(next: Search) {
    const positive = canRank(conditions(next));
    // Eine neue Textsuche startet nach Relevanz. Danach hat die gewählte Spalte Vorrang.
    if (positive && !ranked) update({ ...next, sort: "rank", desc: false });
    else if (!positive && f.sort === "rank")
      update({ ...next, sort: "code", desc: false });
    else update(next);
  }
  const reset = () => update({ ...initial, photos: f.photos });
  const height = f.photos ? 260 : [40, 45, 52][size];
  useLayoutEffect(() => {
    const el = list.current;
    if (!el || !ids?.length) return;
    let top = scrollRef.current;
    const index = anchor === undefined ? -1 : ids.indexOf(anchor);
    if (index >= 0) {
      const columnsPerRow = f.photos
        ? Math.max(1, Math.floor((el.clientWidth + 16) / 254))
        : 1;
      const row = Math.floor(index / columnsPerRow) * height;
      const visibleHeight = el.clientHeight - (f.photos ? 0 : 33);
      top = Math.min(row, Math.max(top, row + height - visibleHeight));
    }
    el.scrollTop = top;
    el.scrollLeft = left.current;
    if (focusSort.current) {
      el.querySelector<HTMLButtonElement>(".head .sorted")?.focus({
        preventScroll: true,
      });
      focusSort.current = false;
    }
    const measure = () =>
      setView({
        top: el.scrollTop,
        width: el.clientWidth,
        height: el.clientHeight,
      });
    const resize = new ResizeObserver(measure);
    measure();
    resize.observe(el);
    return () => resize.disconnect();
  }, [ids, scrollRef, anchor, height, f.photos]);
  const cols = f.photos ? Math.max(1, Math.floor((view.width + 16) / 254)) : 1;
  const chunk = f.photos ? 2 : 24;
  const start =
    Math.max(
      0,
      Math.floor(view.top / height / chunk) * chunk - (f.photos ? 1 : 12),
    ) * cols;
  const end = start + (Math.ceil(view.height / height) + 2 * chunk) * cols;
  const visible = ids?.slice(start, end) ?? [];
  const { data: rows, error: rowError } = useQuery<Row[]>(
    "rows",
    visible.length ? { ids: visible } : null,
  );
  if (!f.photos && !meta.count)
    return (
      <section className="collection emptyCollection">
        <h1>{t("Sammlung", "Collection")}</h1>
        <div className="empty">
          <img width="80" height="80" src="/crystal-journey.svg" alt="" />
          <h2>
            {meta.trashed
              ? t("Deine Sammlung ist leer", "Your collection is empty")
              : t("Deine erste Stufe", "Your first specimen")}
          </h2>
          <p>
            {meta.trashed
              ? t(
                  "Du kannst gelöschte Stufen aus dem Papierkorb zurückholen oder eine neue Stufe anlegen.",
                  "Restore specimens from Trash or add a new specimen.",
                )
              : t(
                  "Starte mit einem Mineralnamen. Fundort und Fotos kannst du direkt beim Anlegen oder später hinzufügen.",
                  "Start with a mineral name. You can add the locality and photos now or come back to them later.",
                )}
          </p>
          <div className="tools">
            <Button
              appearance="primary"
              data-tutorial="add"
              icon={<Add20Regular />}
              onClick={add}
            >
              {t("Neue Stufe", "New specimen")}
            </Button>
            {meta.trashed ? (
              <Button icon={<Delete20Regular />} onClick={showTrash}>
                {t("Zum Papierkorb", "Open Trash")}
              </Button>
            ) : (
              <Button icon={<BookOpen20Regular />} onClick={startTutorial}>
                {t("Rundgang starten", "Take a tour")}
              </Button>
            )}
          </div>
        </div>
      </section>
    );
  const sortBy = (key: string) =>
    update({ sort: key, desc: f.sort === key ? !f.desc : key === "photo" });
  const { columns, style } = collectionColumns(meta.customFields);
  const hidden = [
    ["kind", t("Erwerb", "Acquisition")],
    ["value", t("Wert", "Value")],
  ];
  const moreSort = t(
    "Nach Erwerb oder Wert sortieren",
    "Sort by acquisition or value",
  );
  const photoSortLabel =
    f.sort === "photo" && f.desc
      ? t(
          "Stufen ohne Foto zuerst anzeigen",
          "Show specimens without photos first",
        )
      : t(
          "Stufen mit Foto zuerst anzeigen",
          "Show specimens with photos first",
        );
  const arrow = f.desc ? <ArrowDown16Regular /> : <ArrowUp16Regular />;
  const selectable =
    features.excelEnabled || features.htmlEnabled || features.labelsEnabled;
  const full = ids?.length && ids.length === selection.size;
  const exportCount = selection.size || ids?.length || 0;
  const exportLabel =
    number(exportCount) +
    (selection.size ? t(" ausgewählte ", " selected ") : " ") +
    specimenLabel(exportCount);
  async function exportRows() {
    if (!ids?.length || exporting) return;
    setExporting(true);
    try {
      await exportXlsx(listOrder(ids, selection), notify);
    } finally {
      setExporting(false);
    }
  }
  const count = (
    <span className="count" aria-live="polite">
      {selectable && selection.size > 0
        ? number(selection.size) + t(" ausgewählt · ", " selected · ")
        : ""}
      {ids
        ? `${number(ids.length)} ${t("von", "of")} ${number(total)} ${specimenLabel(total)}` +
          (f.photos ? t(" mit Foto", " with photos") : "")
        : t("Suche …", "Searching …")}
    </span>
  );
  const toggle = (id: number) => {
    const next = new Set(selection);
    if (!next.delete(id)) next.add(id);
    setSelection(next);
  };
  return (
    <section className="collection">
      {htmlIds && (
        <Suspense fallback={null}>
          <HtmlExport
            ids={htmlIds}
            meta={meta}
            notify={notify}
            close={() => setHtmlIds(undefined)}
          />
        </Suspense>
      )}
      {zoom && viewer.data?.photos.length ? (
        <PhotoViewer
          photos={viewer.data.photos}
          initialId={zoom.photo!}
          title={zoom.mineral || zoom.code || t("Ohne Namen", "Unnamed")}
          open={() => open(zoom.id)}
          close={() => setZoom(undefined)}
        />
      ) : null}
      {viewer.error && <div role="alert">{viewer.error}</div>}
      <div className="tools collectionTitle">
        <h1>{f.photos ? t("Fotos", "Photos") : t("Sammlung", "Collection")}</h1>
        {!f.photos && (
          <div className="tools actions">
            <Button
              data-tutorial="add"
              appearance="primary"
              icon={<Add20Regular />}
              onClick={add}
            >
              {t("Neue Stufe", "New specimen")}
            </Button>
            {features.excelEnabled && (
              <Button
                data-tutorial="excel"
                appearance="subtle"
                disabled={!ids?.length || exporting}
                icon={
                  exporting ? (
                    <Spinner size="tiny" />
                  ) : (
                    <ArrowExportLtr20Regular />
                  )
                }
                title={t(
                  `${exportLabel} als Excel-Datei (.xlsx) exportieren`,
                  `Export ${exportLabel} to Excel (.xlsx)`,
                )}
                onClick={exportRows}
              >
                {exporting
                  ? t("Export läuft …", "Exporting …")
                  : selection.size
                    ? t("Auswahl als Excel", "Selection to Excel")
                    : t("Treffer als Excel", "Results to Excel")}
              </Button>
            )}
            {features.htmlEnabled && (
              <Button
                appearance="subtle"
                disabled={!ids?.length || exporting}
                icon={<Code20Regular />}
                title={t(
                  `${exportLabel} als Webgalerie exportieren`,
                  `Export ${exportLabel} as a web gallery`,
                )}
                onClick={() => ids && setHtmlIds(listOrder(ids, selection))}
              >
                {selection.size
                  ? t("Auswahl als HTML", "Selection to HTML")
                  : t("Treffer als HTML", "Results to HTML")}
              </Button>
            )}
            {features.labelsEnabled && (
              <Button
                data-tutorial="labels"
                appearance="subtle"
                disabled={!ids?.length || exporting}
                icon={<Tag20Regular />}
                title={
                  selection.size
                    ? t(
                        "Auswahl zur Etikettenliste hinzufügen und drucken",
                        "Add selected specimens to the label list and print",
                      )
                    : ids && ids.length < meta.count
                      ? t(
                          "Treffer zur Etikettenliste hinzufügen und drucken",
                          "Add results to the label list and print",
                        )
                      : t(
                          "Druckauftrag öffnen. Zum Hinzufügen Stufen markieren oder Treffer eingrenzen.",
                          "Open the print job. Select specimens or narrow down the results to add labels.",
                        )
                }
                onClick={labels}
              >
                {selection.size || (ids && ids.length < meta.count)
                  ? t("Zur Etikettenliste", "Add to label list")
                  : t("Etiketten", "Labels")}
              </Button>
            )}
            {meta.customFields.length > 0 && (
              <ColumnPicker
                fields={meta.customFields}
                applied={(selected) => {
                  if (
                    isCustom(f.sort) &&
                    !meta.customFields.some(
                      (field) =>
                        f.sort === customKey(field) &&
                        selected.includes(field.id),
                    )
                  ) {
                    update({ sort: ranked ? "rank" : "code", desc: false });
                  }
                  refreshInPlace();
                }}
              />
            )}
          </div>
        )}
        {count}
      </div>
      <SearchControls search={f} meta={meta} change={search} reset={reset} />
      {error || rowError ? (
        <div role="alert">{error || rowError}</div>
      ) : !ids ? (
        <Spinner label={t("Sammlung wird geladen …", "Loading collection …")} />
      ) : !ids.length ? (
        <div className="empty">
          {total === 0 && f.photos ? (
            <>
              <ImageMultipleRegular />
              <h2>{t("Keine Fotos sichtbar", "No photos visible")}</h2>
              <p>
                {meta.refs > 0 && (
                  <>
                    {number(meta.refs)}{" "}
                    {meta.refs === 1
                      ? t(
                          "Stufe hat einen Fotoverweis aus der Tabelle.",
                          "specimen has a photo reference from the spreadsheet.",
                        )
                      : t(
                          "Stufen haben Fotoverweise aus der Tabelle.",
                          "specimens have photo references from the spreadsheet.",
                        )}
                    <br />
                  </>
                )}
                {!meta.count
                  ? t(
                      "Lege in der Sammlung eine Stufe an und füge ihr ein Foto hinzu.",
                      "Add your first specimen in Collection and attach a photo.",
                    )
                  : t(
                      "Öffne eine Stufe und wähle „Foto hinzufügen“. Du kannst jedes Foto direkt auswählen, egal wie die Datei heißt.",
                      "Open a specimen and choose “Add photo”. You can select any photo, whatever its file name.",
                    )}
              </p>
              <Button appearance="primary" onClick={collection}>
                {t("Zur Sammlung", "Go to collection")}
              </Button>
            </>
          ) : (
            <>
              <h2>{t("Keine Treffer", "No results")}</h2>
              {query.rules.length > 0 && (
                <Button onClick={() => search(removeLast(f))}>
                  {t("Letzten Filter entfernen", "Remove last filter")}
                </Button>
              )}
              <Button onClick={reset}>
                {t("Suche und Filter zurücksetzen", "Reset search and filters")}
              </Button>
            </>
          )}
        </div>
      ) : (
        <div
          className={
            f.photos
              ? "gallery scroll"
              : "table scroll" +
                (selectable ? "" : " noSelection") +
                (style ? " withCustomColumns" : "")
          }
          style={f.photos ? undefined : (style as CSSProperties)}
          ref={list}
          onScroll={(e) => {
            const top = e.currentTarget.scrollTop;
            left.current = e.currentTarget.scrollLeft;
            if (top === scrollRef.current) return;
            scrollRef.current = top;
            setView((v) => ({ ...v, top }));
          }}
        >
          {!f.photos && (
            <div className="grid head">
              {selectable && (
                <Checkbox
                  aria-label={t("Alle Treffer auswählen", "Select all results")}
                  checked={full ? true : selection.size ? "mixed" : false}
                  onChange={() => setSelection(new Set(full ? [] : ids))}
                />
              )}
              <button
                type="button"
                className="plain photoSort"
                onClick={() => sortBy("photo")}
                title={photoSortLabel}
                aria-label={photoSortLabel}
              >
                <Image16Regular />
                {f.sort === "photo" && arrow}
              </button>
              {columns.map(({ key, label, field }) => (
                <button
                  key={key}
                  data-column={key}
                  data-kind={field?.kind}
                  className={f.sort === key ? "plain sorted" : "plain"}
                  onFocus={(event) => {
                    if (style && event.currentTarget.matches(":focus-visible"))
                      event.currentTarget.scrollIntoView({
                        block: "nearest",
                        inline: "nearest",
                      });
                  }}
                  onClick={(event) => {
                    focusSort.current = event.detail === 0;
                    sortBy(key);
                  }}
                  title={
                    field
                      ? t(`Nach ${label} sortieren`, `Sort by ${label}`)
                      : sortLabel(label)
                  }
                >
                  <span>{label}</span>
                  {f.sort === key && arrow}
                </button>
              ))}
              <Menu hasIcons>
                <MenuTrigger disableButtonEnhancement>
                  <button
                    className="plain"
                    title={moreSort}
                    aria-label={moreSort}
                  >
                    <MoreHorizontal16Regular />
                    {hidden.some(([key]) => key === f.sort) && arrow}
                  </button>
                </MenuTrigger>
                <MenuPopover>
                  <MenuList>
                    {hidden.map(([key, label]) => (
                      <MenuItem
                        key={key}
                        icon={f.sort === key ? arrow : undefined}
                        onClick={() => sortBy(key)}
                      >
                        {sortLabel(label)}
                      </MenuItem>
                    ))}
                    {ranked && f.sort !== "rank" && (
                      <MenuItem
                        onClick={() => update({ sort: "rank", desc: false })}
                      >
                        {t("Nach Relevanz sortieren", "Sort by relevance")}
                      </MenuItem>
                    )}
                  </MenuList>
                </MenuPopover>
              </Menu>
            </div>
          )}
          <div
            className="spacer"
            style={{ height: Math.ceil(ids.length / cols) * height }}
          >
            <div
              className={f.photos ? "cards" : "slice"}
              style={{
                top: (start / cols) * height,
                gridTemplateColumns: "repeat(" + cols + ", minmax(0, 1fr))",
              }}
            >
              {rows?.map((row) =>
                f.photos ? (
                  <Card key={row.id} className="photoCard">
                    <CardPreview>
                      <button
                        className="plain enlarge"
                        aria-label={
                          row.mineral +
                          t(" – Foto vergrößern", " – Enlarge photo")
                        }
                        onClick={() => setZoom(row)}
                      >
                        <Photo
                          key={row.photo}
                          id={row.photo!}
                          thumb
                          alt={row.mineral}
                        />
                      </button>
                      <PhotoActions
                        photo={{
                          id: row.photo!,
                          favorite: row.favorite,
                          hidden: row.hidden,
                        }}
                        notify={notify}
                        refresh={refresh}
                      />
                    </CardPreview>
                    <button
                      className="plain photoTitle"
                      title={t("Stufe öffnen", "Open specimen")}
                      onClick={() => open(row.id)}
                    >
                      <span>
                        <strong>
                          {highlights.field("mineral", row.mineral)}
                        </strong>
                        <small>{highlights.field("code", row.code)}</small>
                      </span>
                      <ChevronRight20Regular />
                    </button>
                  </Card>
                ) : (
                  <div
                    className={
                      "grid row" +
                      (selectable && selection.has(row.id) ? " selected" : "")
                    }
                    key={row.id}
                    style={{ height }}
                  >
                    {selectable && (
                      <Checkbox
                        aria-label={
                          t("Stufe auswählen ", "Select specimen ") +
                          (row.code || row.mineral)
                        }
                        checked={selection.has(row.id)}
                        onChange={() => toggle(row.id)}
                      />
                    )}
                    <button
                      type="button"
                      className="plain rowData"
                      onClick={() => open(row.id)}
                    >
                      <span
                        title={
                          row.photo
                            ? t("Foto verknüpft", "Photo linked")
                            : row.reference
                              ? t(
                                  "Fotoverweis aus der Tabelle, keine Datei verknüpft",
                                  "Photo reference from the spreadsheet, no file linked",
                                )
                              : ""
                        }
                      >
                        {row.photo ? (
                          <Image16Regular
                            aria-label={t("Foto verknüpft", "Photo linked")}
                          />
                        ) : row.reference ? (
                          <Link16Regular
                            aria-label={t(
                              "Nur Fotoverweis",
                              "Photo reference only",
                            )}
                          />
                        ) : null}
                      </span>
                      {columns.map((column) => {
                        const value = column.field
                          ? formatCustomValue(
                              column.field,
                              row.customValues[column.field.id],
                            )
                          : row[column.key];
                        return (
                          <span
                            key={column.key}
                            data-column={column.key}
                            data-kind={column.field?.kind}
                            title={value}
                          >
                            {highlights.field(column.key, value, row.placeId) ||
                              column.fallback}
                          </span>
                        );
                      })}
                    </button>
                    <Acquisition fields={row} highlights={highlights} />
                  </div>
                ),
              )}
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
