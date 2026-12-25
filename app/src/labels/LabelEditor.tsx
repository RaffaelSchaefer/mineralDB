import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Button, Spinner } from "@fluentui/react-components";
import {
  ArrowLeft20Regular,
  ArrowRedo20Regular,
  ArrowUndo20Regular,
  ChevronLeft20Regular,
  ChevronRight20Regular,
  Delete20Regular,
  Dismiss16Regular,
  DocumentPdf20Regular,
  PaintBrush20Regular,
  Print20Regular,
  Save20Regular,
  TableSimple20Regular,
} from "@fluentui/react-icons";
import { number, useQuery, type Row } from "../api";
import { Confirm } from "../shared";
import { TitleBar } from "../TitleBar";
import { Canvas, PrintPreview } from "./Artwork";
import {
  BoxControls,
  DesignControls,
  FieldTools,
  PaperControls,
  Position,
  mm,
} from "./Controls";
import {
  arrange,
  createDesign,
  drawLabel,
  pt,
  presets,
  type Design,
  type Item,
} from "./design";
import { loadFonts, type Metrics } from "./fonts";
import { output, specimen } from "./output";
import { layoutSheet } from "./sheet";
import {
  lastDraft,
  remember,
  reusable,
  savedTemplates,
  storeTemplates,
  type Draft,
  type Saved,
} from "./templates";
import "./labels.css";

function Modal({
  className = "confirm",
  label,
  children,
  close,
}: {
  className?: string;
  label: string;
  children: ReactNode;
  close: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    dialog.querySelector<HTMLButtonElement>(".labelHeading button")?.focus();
    return () => dialog.close();
  }, []);
  return (
    <dialog
      className={className}
      aria-label={label}
      ref={ref}
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
    >
      {children}
    </dialog>
  );
}

function Pager({
  page,
  count,
  label,
  go,
}: {
  page: number;
  count: number;
  label: string;
  go: (n: number) => void;
}) {
  return (
    <div className="labelPager">
      <Button
        size="small"
        appearance="subtle"
        icon={<ChevronLeft20Regular />}
        disabled={page <= 0}
        aria-label="Zurückblättern"
        onClick={() => go(page - 1)}
      />
      <span>
        {label} {number(page + 1)} von {number(count)}
      </span>
      <Button
        size="small"
        appearance="subtle"
        icon={<ChevronRight20Regular />}
        disabled={page >= count - 1}
        aria-label="Weiterblättern"
        onClick={() => go(page + 1)}
      />
    </div>
  );
}

const storageWarning =
  "Der lokale Speicher ist voll oder gesperrt. Die Vorlage wurde nicht gespeichert.";

export default function LabelEditor({
  ids,
  selected,
  close,
}: {
  ids: number[];
  selected: boolean;
  close: () => void;
}) {
  const [history, setHistory] = useState(() => ({
    past: [] as Draft[],
    current: lastDraft(),
    future: [] as Draft[],
  }));
  const { past, current, future } = history;
  const { sheet, design } = current;
  const [templates, setTemplates] = useState(savedTemplates);
  const [saveName, setSaveName] = useState<string>();
  const [deleting, setDeleting] = useState(false);
  const [selection, select] = useState(-1);
  const [paper, showPaper] = useState(false);
  const [page, setPage] = useState(0);
  const [row, setRow] = useState(0);
  const [metrics, setMetrics] = useState<Metrics>();
  const [fontError, setFontError] = useState(false);
  const [notice, setNotice] = useState<{ message: string; error: boolean }>();
  const [progress, setProgress] = useState("");
  const abort = useRef<AbortController | null>(null);
  const report = (message: string, error = true) =>
    setNotice({ message, error });
  const layout = useMemo(() => layoutSheet(sheet, ids.length), [sheet, ids]);
  const boxes = useMemo(
    () => (layout.error === null ? arrange(design, sheet) : []),
    [design, sheet, layout],
  );
  const pages = layout.error === null ? layout.pages : 1;
  const index = Math.min(page, pages - 1);
  const slots = paper && layout.error === null ? layout.page(index) : [];
  const first = slots[0]?.index ?? row;
  const visible = ids.slice(first, (slots.at(-1)?.index ?? row) + 1);
  const { data, error } = useQuery<Row[]>("rows", { ids: visible });
  const rows = useMemo(() => data?.map(specimen), [data]);
  const previewError =
    layout.error ||
    error ||
    (fontError
      ? "Die Schriften konnten nicht geladen werden. Öffne den Editor erneut."
      : rows &&
          (rows.length !== visible.length ||
            data?.some((entry, i) => entry.id !== visible[i]))
        ? "Die Sammlung hat sich geändert. Öffne den Editor erneut."
        : undefined);
  const labels = useMemo(() => {
    if (previewError || !metrics || !rows) return [];
    return rows.map((entry) =>
      drawLabel(current, boxes, entry, metrics.measure),
    );
  }, [previewError, metrics, rows, current, boxes]);
  const minimum = labels.reduce(
    (low, label) =>
      label.marks.reduce(
        (n, mark) => (mark.kind === "text" ? Math.min(n, mark.size * pt) : n),
        low,
      ),
    Infinity,
  );
  const tooMany = ids.length * sheet.copies > 150_000;
  const disabled =
    tooMany ||
    !!previewError ||
    !metrics ||
    !rows ||
    !design.items.some((i) => i.visible);
  const saved = templates.find((t) => t.name === current.name);
  const modified = useMemo(() => {
    if (
      saved &&
      (current.marks !== saved.marks ||
        JSON.stringify(reusable(current).sheet) !== JSON.stringify(saved.sheet))
    )
      return true;
    return (
      JSON.stringify(design) !==
      JSON.stringify(saved?.design ?? createDesign(design.preset))
    );
  }, [current, design, saved]);
  const name = saveName?.trim();
  const exists = templates.some((t) => t.name === name);
  const focused = design.items[selection]?.visible ? selection : -1;

  useEffect(() => {
    void loadFonts().then(setMetrics, () => setFontError(true));
  }, []);
  useEffect(() => {
    if (layout.error) return;
    const timer = setTimeout(() => {
      try {
        remember(current);
      } catch {
        report(storageWarning);
      }
    }, 400);
    return () => clearTimeout(timer);
  }, [current, layout]);

  function leave() {
    if (!layout.error) {
      try {
        remember(current);
      } catch {
        /* Manuelles Speichern meldet Platzmangel. */
      }
    }
    close();
  }
  function change(values: Partial<Draft>) {
    setNotice(undefined);
    setHistory((old) => ({
      past: [...old.past.slice(-49), old.current],
      current: { ...old.current, ...values },
      future: [],
    }));
  }
  function travel(back: boolean) {
    const target = back ? past.at(-1) : future[0];
    if (!target) return;
    setNotice(undefined);
    setHistory({
      past: back ? past.slice(0, -1) : [...past, current],
      current: target,
      future: back ? [current, ...future] : future.slice(1),
    });
  }
  function patch(values: Partial<Design>) {
    change({ design: { ...design, ...values } });
  }
  function update(i: number, values: Partial<Item>) {
    patch({
      items: design.items.map((item, k) =>
        k === i ? { ...item, ...values } : item,
      ),
    });
  }
  const editing = { design, selection: focused, select, patch, update };
  function chooseTemplate(value: string) {
    const own = templates.find((t) => "saved:" + t.name === value);
    if (own)
      change({
        ...own,
        sheet: { ...own.sheet, copies: sheet.copies, start: 1 },
      });
    else
      change({
        design: createDesign(value as Design["preset"]),
        name: undefined,
      });
    select(-1);
    setPage(0);
  }
  function save(list: Saved[], newName?: string) {
    try {
      storeTemplates(list);
      setTemplates(list);
      setHistory((old) => ({
        ...old,
        current: { ...old.current, name: newName },
      }));
      report(
        newName
          ? "Vorlage „" + newName + "“ gespeichert."
          : "Vorlage gelöscht.",
        false,
      );
    } catch {
      report(storageWarning);
    }
    setSaveName(undefined);
    setDeleting(false);
  }
  async function exportPdf(action: "save" | "open") {
    if (layout.error !== null || !metrics || abort.current) return;
    const controller = new AbortController();
    abort.current = controller;
    setProgress("Etiketten werden vorbereitet …");
    setNotice(undefined);
    try {
      const result = await output(
        action,
        ids,
        current,
        layout,
        metrics,
        controller.signal,
        setProgress,
      );
      if (result === "saved") report("PDF gespeichert.", false);
      if (result === "printed") report("Druckauftrag übergeben.", false);
      if (result === "opened")
        report(
          "PDF geöffnet. Wähle im Druckdialog „Tatsächliche Größe“ oder 100 %.",
          false,
        );
    } catch (e) {
      if (!controller.signal.aborted)
        report(e instanceof Error ? e.message : String(e));
    } finally {
      abort.current = null;
      setProgress("");
    }
  }
  const preview =
    metrics && rows && layout.error === null && !previewError
      ? {
          template: current,
          boxes,
          rows,
          labels,
          index,
          first,
          measure: metrics.measure,
        }
      : null;
  const title = number(ids.length) + (selected ? " ausgewählt" : " Treffer");
  return (
    <Modal className="labelEditor" label="Etiketten" close={leave}>
      <TitleBar notify={report} />
      <div className="labelHeading">
        <Button
          appearance="subtle"
          icon={<ArrowLeft20Regular />}
          title="Zur Sammlung"
          aria-label="Zur Sammlung"
          onClick={leave}
        />
        <h1>Etiketten</h1>
        <span className="labelCount">{title}</span>
        <div className="labelHistory">
          <Button
            appearance="subtle"
            title="Rückgängig"
            aria-label="Rückgängig"
            icon={<ArrowUndo20Regular />}
            disabled={!past.length}
            onClick={() => travel(true)}
          />
          <Button
            appearance="subtle"
            title="Wiederholen"
            aria-label="Wiederholen"
            icon={<ArrowRedo20Regular />}
            disabled={!future.length}
            onClick={() => travel(false)}
          />
        </div>
        <Button
          appearance="subtle"
          icon={<Save20Regular />}
          disabled={!!layout.error}
          onClick={() => setSaveName(saved?.name ?? "")}
        >
          Vorlage speichern
        </Button>
        <Button
          icon={<DocumentPdf20Regular />}
          disabled={disabled}
          onClick={() => exportPdf("save")}
        >
          PDF speichern
        </Button>
        <Button
          appearance="primary"
          icon={<Print20Regular />}
          title="Etiketten in Originalgröße drucken"
          disabled={disabled}
          onClick={() => exportPdf("open")}
        >
          Drucken …
        </Button>
      </div>
      {notice && (
        <div role={notice.error ? "alert" : "status"} className="labelNote">
          {notice.message}
          <Button
            appearance="subtle"
            size="small"
            aria-label="Hinweis schließen"
            icon={<Dismiss16Regular />}
            onClick={() => setNotice(undefined)}
          />
        </div>
      )}
      <div className="labelBody">
        <aside className="labelPanel">
          <div className="labelTabs">
            <button
              type="button"
              className="plain"
              aria-pressed={paper}
              onClick={() => showPaper(true)}
            >
              <TableSimple20Regular />
              Blatt
            </button>
            <button
              type="button"
              className="plain"
              aria-pressed={!paper}
              onClick={() => showPaper(false)}
            >
              <PaintBrush20Regular />
              Gestaltung
            </button>
          </div>
          <div className="scroll" key={String(paper)}>
            {paper ? (
              <PaperControls template={current} change={change} />
            ) : (
              <>
                <div className="labelGroup labelTemplates">
                  <label>
                    Vorlage
                    <select
                      value={
                        modified
                          ? "draft"
                          : saved
                            ? "saved:" + saved.name
                            : design.preset
                      }
                      onChange={(e) => chooseTemplate(e.target.value)}
                    >
                      {modified && (
                        <option value="draft" disabled>
                          {saved?.name ?? design.preset} (bearbeitet)
                        </option>
                      )}
                      {presets.map((preset) => (
                        <option key={preset}>{preset}</option>
                      ))}
                      {!!templates.length && (
                        <optgroup label="Eigene Vorlagen">
                          {templates.map((t) => (
                            <option key={t.name} value={"saved:" + t.name}>
                              {t.name}
                            </option>
                          ))}
                        </optgroup>
                      )}
                    </select>
                  </label>
                  {saved && (
                    <Button
                      appearance="subtle"
                      icon={<Delete20Regular />}
                      aria-label="Vorlage löschen"
                      title="Vorlage löschen"
                      onClick={() => setDeleting(true)}
                    />
                  )}
                </div>
                {design.preset === "Sammlungsdose" && (
                  <BoxControls
                    {...editing}
                    sheet={sheet}
                    resize={(width, height) => {
                      change({ sheet: { ...sheet, width, height, start: 1 } });
                      setPage(0);
                    }}
                    custom={() => showPaper(true)}
                  />
                )}
                <DesignControls {...editing} />
              </>
            )}
          </div>
        </aside>
        <div className="labelWork">
          <div className="labelBar">
            <h2>{paper ? "Druckvorschau" : "Etikett"}</h2>
            {layout.error === null && (
              <span>
                {paper
                  ? mm(layout.width) + " × " + mm(layout.height)
                  : mm(sheet.width) + " × " + mm(sheet.height)}{" "}
                mm
              </span>
            )}
            <Pager
              page={paper ? index : row}
              count={paper ? pages : ids.length}
              label={paper ? "Blatt" : "Stufe"}
              go={paper ? setPage : setRow}
            />
            <Button
              size="small"
              appearance="subtle"
              icon={paper ? <PaintBrush20Regular /> : <TableSimple20Regular />}
              onClick={() => showPaper(!paper)}
            >
              {paper ? "Gestalten" : "Druckvorschau"}
            </Button>
          </div>
          {!paper && layout.error === null && (
            <div className="labelTools">
              <FieldTools
                key={focused}
                {...editing}
                sheet={sheet}
                report={report}
              />
            </div>
          )}
          {previewError ? (
            <div className="empty" role="alert">
              {previewError}
              {layout.error && !paper && (
                <Button onClick={() => showPaper(true)}>Blatt anpassen</Button>
              )}
            </div>
          ) : !preview || layout.error !== null ? (
            <Spinner label="Vorschau wird geladen …" />
          ) : paper ? (
            <PrintPreview
              {...preview}
              layout={layout}
              start={(start) => change({ sheet: { ...sheet, start } })}
            />
          ) : (
            <Canvas
              {...preview}
              selection={focused}
              select={select}
              move={(i, box) => update(i, { box })}
            />
          )}
          {!paper && focused < 0 && <div className="labelPositionSpace" />}
          {!paper && focused >= 0 && boxes[focused] && (
            <Position
              key={focused}
              sheet={sheet}
              box={boxes[focused]}
              move={(box) => update(focused, { box })}
            />
          )}
          {tooMany && !layout.error && (
            <div role="alert" className="labelNote">
              Mehr als 150.000 Etiketten. Reduziere die Kopien oder teile die
              Auswahl auf.
            </div>
          )}
          {layout.error === null && (
            <div className="labelSummary">
              <span>
                {sheet.format === "custom"
                  ? "Eigenes Format"
                  : "DIN " + sheet.format}{" "}
                · {layout.columns} × {layout.rows} · {layout.capacity} pro Blatt
              </span>
              {minimum < 4 && (
                <output
                  className="labelTiny"
                  title="Vergrößere das Feld oder das Etikett, wenn der Text beim Probedruck schwer zu lesen ist."
                >
                  Kleine Schrift ·{" "}
                  {minimum.toLocaleString("de-DE", {
                    maximumFractionDigits: 1,
                  })}{" "}
                  pt
                </output>
              )}
              <strong>
                {number(ids.length * sheet.copies)}{" "}
                {ids.length * sheet.copies === 1 ? "Etikett" : "Etiketten"} auf{" "}
                {number(pages)} {pages === 1 ? "Blatt" : "Blättern"}
              </strong>
            </div>
          )}
          {paper && (
            <small className="labelTip">
              Gestrichelte Hilfslinien werden nicht gedruckt. Wähle im
              Druckdialog 100 % oder „Tatsächliche Größe“.
            </small>
          )}
        </div>
      </div>
      {saveName !== undefined && (
        <Modal label="Vorlage speichern" close={() => setSaveName(undefined)}>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (name)
                save(
                  [
                    ...templates.filter((t) => t.name !== name),
                    { ...reusable(current), name },
                  ],
                  name,
                );
            }}
          >
            <h2>Vorlage speichern</h2>
            <p>
              Blatt, Gestaltung und Logo bleiben auf diesem Gerät. Startposition
              und Kopien gelten nur für diesen Druck.
            </p>
            <label>
              Name der Vorlage
              <input
                className="labelText"
                maxLength={70}
                value={saveName}
                onChange={(e) => setSaveName(e.target.value)}
              />
            </label>
            <div className="tools">
              <Button type="button" onClick={() => setSaveName(undefined)}>
                Abbrechen
              </Button>
              <Button type="submit" appearance="primary" disabled={!name}>
                {exists ? "Vorlage ersetzen" : "Speichern"}
              </Button>
            </div>
          </form>
        </Modal>
      )}
      {deleting && saved && (
        <Confirm
          title="Vorlage löschen?"
          text={
            "„" +
            saved.name +
            "“ wird von diesem Gerät entfernt. Der aktuelle Entwurf bleibt geöffnet."
          }
          action="Löschen"
          cancel={() => setDeleting(false)}
          accept={() => save(templates.filter((t) => t !== saved))}
        />
      )}
      {progress && (
        <Modal label="PDF wird erstellt" close={() => abort.current?.abort()}>
          <Spinner label={progress} />
          <div className="tools">
            <Button onClick={() => abort.current?.abort()}>Abbrechen</Button>
          </div>
        </Modal>
      )}
    </Modal>
  );
}
