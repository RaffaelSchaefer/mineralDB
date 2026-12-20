import {
  useEffect,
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
  SearchBox,
  Select,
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
  Dismiss16Regular,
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
const columns = [
  ["code", "Nummer"],
  ["mineral", "Mineral"],
  ["place", "Fundort"],
  ["country", "Land"],
];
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
  const { data: ids, error } = useQuery<number[]>(
    "find",
    { filter: f },
    0,
    f.q ? 125 : 0,
  );
  const total = f.photos ? meta.photos : meta.count;
  const site = f.place ? meta.places.find((p) => p.id === f.place) : undefined;
  const countries = useMemo(
    () =>
      [...new Set(meta.places.map((p) => p.country).filter(Boolean))].sort(
        (a, b) => a.localeCompare(b, "de"),
      ),
    [meta],
  );
  const minerals = useMemo(
    () => meta.minerals.map(([name]) => <option key={name}>{name}</option>),
    [meta],
  );
  const update = (patch: Partial<Filter>) => {
    scrollRef.current = 0;
    if (list.current) list.current.scrollTop = 0;
    setView((v) => ({ ...v, top: 0 }));
    setSelection(new Set());
    change({ ...f, ...patch });
  };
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
  useEffect(() => {
    function key(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "f") {
        e.preventDefault();
        document.querySelector<HTMLInputElement>("#search")?.select();
      }
    }
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, []);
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
  const search = (
    <SearchBox
      id="search"
      className="search"
      aria-label="Sammlung durchsuchen"
      placeholder="Nummer, Mineral, Fundort …"
      value={f.q}
      onChange={(_, d) => {
        const empty = !d.value.trim();
        // Eine neue Suche ordnet nach Relevanz, bis eine Spalte gewählt wird.
        const sort =
          !empty && !f.q.trim()
            ? { sort: "rank", desc: false }
            : empty && f.sort === "rank"
              ? { sort: "code" }
              : {};
        update({ q: d.value, ...sort });
      }}
    />
  );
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
  const filters = (
    <div className="tools filters">
      <Select
        aria-label="Mineral"
        value={f.mineral}
        onChange={(e) => update({ mineral: e.target.value })}
      >
        <option value="">Alle Mineralien</option>
        {minerals}
        <option value="__missing">Ohne Mineral</option>
      </Select>
      <Select
        aria-label="Land"
        value={f.country}
        onChange={(e) => update({ country: e.target.value })}
      >
        <option value="">Alle Länder</option>
        {countries.map((c) => (
          <option key={c}>{c}</option>
        ))}
        <option value="__missing">Ohne Zuordnung</option>
      </Select>
      {!f.photos && (
        <Select
          aria-label="Erwerb"
          value={f.kind}
          onChange={(e) => update({ kind: e.target.value })}
        >
          <option value="">Alle Erwerbsarten</option>
          <option>Eigenfund</option>
          <option>Kauf</option>
          <option>Tausch</option>
          <option value="__missing">Ohne Angabe</option>
        </Select>
      )}
      {f.photos ? search : count}
    </div>
  );
  const toggle = (id: number) =>
    setSelection((old) => {
      const next = new Set(old);
      if (!next.delete(id)) next.add(id);
      return next;
    });
  return (
    <section className="collection">
      <h1>{f.photos ? "Fotos" : "Sammlung"}</h1>
      {!f.photos && (
        <div className="tools actions">
          <Button appearance="primary" icon={<Add20Regular />} onClick={add}>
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
          {search}
        </div>
      )}
      {filters}
      {f.photos && <div className="galleryCount">{count}</div>}
      {site && (
        <div>
          <Button
            size="small"
            icon={<Dismiss16Regular />}
            onClick={() => update({ place: null })}
          >
            {site.name}
          </Button>
        </div>
      )}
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
                {number(meta.refs)} Stufen verweisen auf Fotos, die beim Import
                nicht gefunden wurden.
                <br />
                Öffne eine Stufe und wähle „Foto hinzufügen“.
              </p>
              <Button appearance="primary" onClick={collection}>
                Zur Sammlung
              </Button>
            </>
          ) : total === 0 ? (
            <>
              <h2>Deine Sammlung ist leer</h2>
              <p>
                Importiere die vorhandene ODS-Tabelle oder lege die erste Stufe
                an.
              </p>
              <Button appearance="primary" onClick={startImport}>
                Sammlung importieren
              </Button>
            </>
          ) : (
            <>
              <h2>Keine Treffer</h2>
              <Button onClick={() => update({ ...initial, photos: f.photos })}>
                Suche und Filter zurücksetzen
              </Button>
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
                    {f.q.trim() && f.sort !== "rank" && (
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
                      <strong>{row.mineral}</strong>
                      <small>{row.code}</small>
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
                              ? "Alter Fotoverweis ohne Dateipfad"
                              : ""
                        }
                      >
                        {(row.photo || row.reference) && <Image16Regular />}
                      </span>
                      <span title={row.code}>{row.code || "Ohne Nummer"}</span>
                      {[
                        row.mineral || "Ohne Namen",
                        row.place,
                        row.country,
                      ].map((s, i) => (
                        <span key={i} title={s}>
                          {s}
                        </span>
                      ))}
                    </button>
                    <Acquisition fields={row} />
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
