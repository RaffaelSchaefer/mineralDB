import {
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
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
  Image16Regular,
  Link16Regular,
  ImageMultipleRegular,
  ArrowImport20Regular,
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
import { canRank, conditions, removeLast, type Search } from "./search";
import { SearchControls } from "./SearchControls";
import { createHighlights } from "./Highlight";

import { listOrder } from "./navigation";

const columns = [
  ["code", "Nummer", "Ohne Nummer"],
  ["mineral", "Mineral", "Ohne Namen"],
  ["companions", "Paragenese"],
  ["form", "Ausprägung"],
  ["place", "Fundort"],
  ["country", "Land"],
] as const;
const hidden = [
  ["kind", "Erwerb"],
  ["value", "Wert"],
];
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
  collection: () => void;
  startImport: () => void;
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
  collection,
  startImport,
  size,
  scrollRef,
}: Props) {
  const [exporting, setExporting] = useState(false);
  const list = useRef<HTMLDivElement>(null);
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
  const sortBy = (key: string) =>
    update({ sort: key, desc: f.sort === key ? !f.desc : key === "photo" });
  const photoSortLabel =
    f.sort === "photo" && f.desc
      ? "Stufen ohne Foto zuerst anzeigen"
      : "Stufen mit Foto zuerst anzeigen";
  const arrow = f.desc ? <ArrowDown16Regular /> : <ArrowUp16Regular />;
  const selectable = features.excelEnabled || features.labelsEnabled;
  const full = ids?.length && ids.length === selection.size;
  const exportCount = selection.size || ids?.length || 0;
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
        ? number(selection.size) + " ausgewählt · "
        : ""}
      {ids
        ? number(ids.length) +
          " von " +
          number(total) +
          " Stufen" +
          (f.photos ? " mit Foto" : "")
        : "Suche …"}
    </span>
  );
  const toggle = (id: number) => {
    const next = new Set(selection);
    if (!next.delete(id)) next.add(id);
    setSelection(next);
  };
  return (
    <section className="collection">
      {zoom && viewer.data?.photos.length ? (
        <PhotoViewer
          photos={viewer.data.photos}
          initialId={zoom.photo!}
          title={zoom.mineral || zoom.code || "Ohne Namen"}
          open={() => open(zoom.id)}
          close={() => setZoom(undefined)}
        />
      ) : null}
      {viewer.error && <div role="alert">{viewer.error}</div>}
      <div className="tools collectionTitle">
        <h1>{f.photos ? "Fotos" : "Sammlung"}</h1>
        {!f.photos && (
          <div className="tools actions">
            <Button
              data-tutorial="add"
              appearance="primary"
              icon={<Add20Regular />}
              onClick={add}
            >
              Neue Stufe
            </Button>
            {!meta.count && (
              <Button
                appearance="subtle"
                icon={<ArrowImport20Regular />}
                onClick={startImport}
              >
                Importieren
              </Button>
            )}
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
                title={
                  number(exportCount) +
                  (selection.size ? " ausgewählte " : " ") +
                  (exportCount === 1 ? "Stufe" : "Stufen") +
                  " als Excel-Datei (.xlsx) exportieren"
                }
                onClick={exportRows}
              >
                {exporting
                  ? "Export läuft …"
                  : selection.size
                    ? "Auswahl als Excel"
                    : "Treffer als Excel"}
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
                    ? "Etikettengrößen für die Auswahl festlegen"
                    : ids && ids.length < meta.count
                      ? "Etikettengrößen für die Treffer festlegen"
                      : "Leeren Druckauftrag öffnen. Markiere zuerst Stufen oder grenze die Liste ein."
                }
                onClick={labels}
              >
                Etiketten
              </Button>
            )}
          </div>
        )}
        {count}
      </div>
      <SearchControls search={f} meta={meta} change={search} reset={reset} />
      {error || rowError ? (
        <div role="alert">{error || rowError}</div>
      ) : !ids ? (
        <Spinner label="Sammlung wird geladen …" />
      ) : !ids.length ? (
        <div className="empty">
          {total === 0 && f.photos ? (
            <>
              <ImageMultipleRegular />
              <h2>Keine Fotos sichtbar</h2>
              <p>
                {meta.refs > 0 && (
                  <>
                    {number(meta.refs)}{" "}
                    {meta.refs === 1
                      ? "Stufe hat einen Fotoverweis"
                      : "Stufen haben Fotoverweise"}{" "}
                    aus der Tabelle.
                    <br />
                  </>
                )}
                Öffne eine Stufe und wähle „Foto hinzufügen“ oder ordne einen
                Fotoordner in den Einstellungen zu.
              </p>
              <Button appearance="primary" onClick={collection}>
                Zur Sammlung
              </Button>
            </>
          ) : total === 0 ? (
            <>
              <h2>Deine Sammlung ist leer</h2>
              <p>
                Importiere eine ODS-Tabelle oder lege eine neue Stufe an.
                Gelöschte Stufen kannst du im Papierkorb wiederherstellen.
              </p>
              <Button appearance="primary" onClick={startImport}>
                Sammlung importieren
              </Button>
            </>
          ) : (
            <>
              <h2>Keine Treffer</h2>
              {query.rules.length > 0 && (
                <Button onClick={() => search(removeLast(f))}>
                  Letzten Filter entfernen
                </Button>
              )}
              <Button onClick={reset}>Suche und Filter zurücksetzen</Button>
            </>
          )}
        </div>
      ) : (
        <div
          className={
            f.photos
              ? "gallery scroll"
              : selectable
                ? "table scroll"
                : "table scroll noSelection"
          }
          ref={list}
          onScroll={(e) => {
            const top = e.currentTarget.scrollTop;
            scrollRef.current = top;
            setView((v) => ({ ...v, top }));
          }}
        >
          {!f.photos && (
            <div className="grid head">
              {selectable && (
                <Checkbox
                  aria-label="Alle Treffer auswählen"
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
              {columns.map(([key, label]) => (
                <button
                  key={key}
                  className="plain"
                  onClick={() => sortBy(key)}
                  title={"Nach " + label + " sortieren"}
                >
                  {label}
                  {f.sort === key && arrow}
                </button>
              ))}
              <Menu hasIcons>
                <MenuTrigger disableButtonEnhancement>
                  <button
                    className="plain"
                    title="Nach Erwerb oder Wert sortieren"
                    aria-label="Nach Erwerb oder Wert sortieren"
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
                        {"Nach " + label + " sortieren"}
                      </MenuItem>
                    ))}
                    {ranked && f.sort !== "rank" && (
                      <MenuItem
                        onClick={() => update({ sort: "rank", desc: false })}
                      >
                        Nach Relevanz sortieren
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
                        aria-label={row.mineral + " – Foto vergrößern"}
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
                      title="Stufe öffnen"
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
                        aria-label={"Stufe auswählen " + row.code}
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
                            ? "Foto verknüpft"
                            : row.reference
                              ? "Fotoverweis aus der Tabelle, keine Datei verknüpft"
                              : ""
                        }
                      >
                        {row.photo ? (
                          <Image16Regular aria-label="Foto verknüpft" />
                        ) : row.reference ? (
                          <Link16Regular aria-label="Nur Fotoverweis" />
                        ) : null}
                      </span>
                      {columns.map(([key, , fallback]) => (
                        <span key={key} title={row[key]}>
                          {highlights.field(key, row[key], row.placeId) ||
                            fallback}
                        </span>
                      ))}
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
