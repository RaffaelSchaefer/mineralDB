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
  Image16Regular,
  ImageMultipleRegular,
  ArrowImport20Regular,
  MoreHorizontal16Regular,
} from "@fluentui/react-icons";
import {
  initial,
  number,
  useQuery,
  type Filter,
  type Row,
  type Meta,
  type Notice,
} from "./api";
import { Acquisition, exportCsv, Photo } from "./shared";
import { canRank, conditions, removeLast, type Search } from "./search";
import { SearchControls } from "./SearchControls";
import { createHighlights } from "./Highlight";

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
type Props = {
  meta: Meta;
  filter: Filter;
  change: (f: Filter) => void;
  open: (id: number) => void;
  add: () => void;
  notify: Notice;
  collection: () => void;
  startImport: () => void;
  size: number;
  scrollRef: RefObject<number>;
};
export default function Collection({
  meta,
  filter: f,
  change,
  open,
  add,
  notify,
  collection,
  startImport,
  size,
  scrollRef,
}: Props) {
  const [selection, setSelection] = useState(new Set<number>());
  const list = useRef<HTMLDivElement>(null);
  const [view, setView] = useState({
    top: 0,
    width: 1000,
    height: 800,
  });
  const query = useMemo(() => conditions(f), [f]);
  const highlights = useMemo(() => createHighlights(query), [query]);
  const ranked = canRank(query);
  const { data: ids, error } = useQuery<number[]>(
    "find",
    { filter: { ...query, sort: f.sort, desc: f.desc, photos: f.photos } },
    0,
    f.q ? 125 : 0,
  );
  const total = f.photos ? meta.photos : meta.count;
  const update = (patch: Partial<Filter>) => {
    scrollRef.current = 0;
    if (list.current) list.current.scrollTop = 0;
    setView((v) => ({ ...v, top: 0 }));
    setSelection(new Set());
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
  useLayoutEffect(() => {
    const el = list.current;
    if (!el || !ids?.length) return;
    el.scrollTop = scrollRef.current;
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
  }, [ids, scrollRef]);
  const cols = f.photos ? Math.max(1, Math.floor((view.width + 16) / 254)) : 1;
  const height = f.photos ? 260 : [40, 45, 52][size];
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
    update({ sort: key, desc: f.sort === key && !f.desc });
  const arrow = f.desc ? <ArrowDown16Regular /> : <ArrowUp16Regular />;
  const full = ids?.length && ids.length === selection.size;
  const count = (
    <span className="count" aria-live="polite">
      {selection.size > 0 ? number(selection.size) + " ausgewählt · " : ""}
      {ids
        ? number(ids.length) +
          " von " +
          number(total) +
          " Stufen" +
          (f.photos ? " mit Foto" : "")
        : "Suche …"}
    </span>
  );
  const toggle = (id: number) =>
    setSelection((old) => {
      const next = new Set(old);
      if (!next.delete(id)) next.add(id);
      return next;
    });
  return (
    <section className="collection">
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
            <Button
              appearance="subtle"
              disabled={!ids?.length}
              icon={<ArrowExportLtr20Regular />}
              onClick={() =>
                exportCsv(selection.size ? [...selection] : (ids ?? []), notify)
              }
            >
              Exportieren
            </Button>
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
              <h2>Noch keine Fotos verknüpft</h2>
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
                Importiere die vorhandene .ods Tabelle oder lege die erste Stufe
                an.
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
          className={f.photos ? "gallery scroll" : "table scroll"}
          ref={list}
          onScroll={(e) => {
            const top = e.currentTarget.scrollTop;
            scrollRef.current = top;
            setView((v) => ({ ...v, top }));
          }}
        >
          {!f.photos && (
            <div className="grid head">
              <Checkbox
                aria-label="Alle Treffer auswählen"
                checked={full ? true : selection.size ? "mixed" : false}
                onChange={() => setSelection(new Set(full ? [] : ids))}
              />
              <span />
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
                  <Card
                    key={row.id}
                    className="photoCard"
                    onClick={() => open(row.id)}
                  >
                    <CardPreview>
                      <Photo
                        key={row.photo}
                        id={row.photo!}
                        thumb
                        alt={row.mineral}
                      />
                    </CardPreview>
                    <div>
                      <strong>
                        {highlights.field("mineral", row.mineral)}
                      </strong>
                      <small>{highlights.field("code", row.code)}</small>
                    </div>
                  </Card>
                ) : (
                  <div
                    className={
                      "grid row" + (selection.has(row.id) ? " selected" : "")
                    }
                    key={row.id}
                    style={{ height }}
                  >
                    <Checkbox
                      aria-label={"Stufe auswählen " + row.code}
                      checked={selection.has(row.id)}
                      onChange={() => toggle(row.id)}
                    />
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
                        {(row.photo || row.reference) && <Image16Regular />}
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
