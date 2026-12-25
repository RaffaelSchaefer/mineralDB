import { useEffect, useMemo, useRef, useState } from "react";
import { Button, Spinner } from "@fluentui/react-components";
import {
  DocumentPdf20Regular,
  Print20Regular,
  Edit20Regular,
  Settings20Regular,
  Dismiss16Regular,
  ZoomIn20Regular,
  TableSimple20Regular,
} from "@fluentui/react-icons";
import { number, useQuery, type Row } from "../api";
import type { LabelJob } from "../navigation";
import { Confirm } from "../shared";
import { Artwork, PrintPreview } from "./Artwork";
import { BoxSize, Numeric, PaperControls, mm } from "./Controls";
import { drawLabel } from "./design";
import type { Metrics } from "./fonts";
import { output, labelLayouts, specimen } from "./output";
import { planSheet, type Packing } from "./packing";
import { boxSizes, type SheetLayout } from "./sheet";
import { SizeList } from "./SizeList";
import { designKey, type Draft } from "./templates";
import { Pager, Modal, TinyText } from "./UI";

import { orderSheet, restoreSizes, type Size, type Order } from "./order";

type Props = {
  job: LabelJob;
  draft: Draft;
  designs: Draft[];
  select: (key: string) => void;
  edit: (index: number, size: Size) => void;
  keep: (order: Order) => void;
  order?: Order;
  metrics: Metrics;
};
const modes = {
  cut: "Gerade Schnitte",
  paper: "Papier sparen",
  manual: "Vorgestanzter Bogen",
} as const;
const pagesText = (n: number) => number(n) + (n === 1 ? " Blatt" : " Blätter");

// Eine Stufe kann durch Kopien auf mehreren Seiten liegen. Beim Umblättern
// die gewählte Seite behalten, sonst zur ersten passenden Seite springen.
function locate(layout: SheetLayout, active: number, page: number) {
  const slots = layout.page(page);
  if (slots.length && slots[0].index <= active && slots.at(-1)!.index >= active)
    return page;
  let left = 0,
    right = layout.pages - 1;
  while (left < right) {
    const mid = Math.floor((left + right) / 2);
    if (layout.page(mid).at(-1)!.index < active) left = mid + 1;
    else right = mid;
  }
  return left;
}

export default function PrintSetup({
  job: { ids, selected },
  order,
  keep,
  draft,
  designs,
  select,
  edit,
  metrics,
}: Props) {
  const [sheet, setSheet] = useState(order?.sheet ?? orderSheet);
  const [marks, setMarks] = useState(order?.marks ?? draft.marks);
  const [mode, setMode] = useState<Packing>(order?.mode ?? "cut");
  const [sizes, setSizes] = useState(() => restoreSizes(ids, order));
  const [active, focus] = useState(() =>
    order ? Math.max(0, ids.indexOf(order.activeId)) : 0,
  );
  const [page, setPage] = useState(0);
  const [zoom, setZoom] = useState(false);
  const [custom, setCustom] = useState(
    !boxSizes.some(([w, h]) => sheet.width === w && sheet.height === h),
  );
  const [settings, showSettings] = useState(order?.mode === "manual");
  const [clear, askClear] = useState(false);
  const [reset, askReset] = useState(false);
  const [confirm, askPrint] = useState(false);
  const [notice, setNotice] = useState<{ error: boolean; message: string }>();
  const [progress, setProgress] = useState("");
  const abort = useRef<AbortController | null>(null);
  const manual = mode === "manual";
  const template = useMemo(
    () => ({ sheet, design: draft.design, marks }),
    [sheet, draft, marks],
  );
  const plans = useMemo(
    () => ({
      cut: planSheet(sheet, ids.length, "cut", sizes),
      paper: planSheet(sheet, ids.length, "paper", sizes),
      manual: planSheet(sheet, ids.length, "manual", sizes),
    }),
    [ids, sheet, sizes],
  );
  const layout = plans[mode];
  const byId = useMemo(
    () => new Map(Array.from(sizes, ([i, size]) => [ids[i], size])),
    [ids, sizes],
  );
  useEffect(() => {
    if (layout.error === null)
      keep({
        sheet,
        mode,
        marks,
        design: designKey(draft),
        activeId: ids[active],
        byId,
      });
  }, [sheet, mode, marks, draft, active, ids, byId, keep, layout]);
  const savings =
    plans.cut.error === null && plans.paper.error === null
      ? plans.cut.pages - plans.paper.pages
      : 0;
  const index = useMemo(
    () => (layout.error === null ? locate(layout, active, page) : 0),
    [layout, active, page],
  );
  const slots = useMemo(
    () => (layout.error === null ? layout.page(index) : []),
    [layout, index],
  );
  const first = zoom ? active : (slots[0]?.index ?? 0);
  const last = zoom ? active : (slots.at(-1)?.index ?? 0);
  const visible = ids.slice(first, last + 1);
  const { data, error } = useQuery<Row[]>(
    "rows",
    layout.error ? null : { ids: visible },
  );
  const previewError =
    layout.error ||
    error ||
    (data &&
    (data.length !== visible.length ||
      data.some((row, i) => row.id !== visible[i]))
      ? "Die Sammlung hat sich geändert. Wähle die Stufen erneut aus."
      : undefined);
  const labels = useMemo(() => {
    if (previewError || !data) return [];
    const layoutFor = labelLayouts(template);
    return data.map((entry, i) => {
      const { template: t, boxes } = layoutFor(sizes.get(first + i) ?? sheet);
      return drawLabel(t, boxes, specimen(entry), metrics.measure);
    });
  }, [data, template, metrics, sizes, sheet, first, previewError]);
  const currentSize = sizes.get(active) ?? sheet;
  const disabled =
    !!previewError ||
    !labels.length ||
    !draft.design.items.some((i) => i.visible);
  const changeSize = (width: number, height: number) => {
    setSheet({ ...sheet, width, height, start: 1 });
    if (sizes.size)
      setSizes(
        new Map(
          [...sizes].filter(
            ([, size]) => size.width !== width || size.height !== height,
          ),
        ),
      );
  };
  function assign(i: number, size: Size) {
    const next = new Map(sizes);
    if (size.width === sheet.width && size.height === sheet.height)
      next.delete(i);
    else next.set(i, size);
    setSizes(next);
    focus(i);
  }
  async function exportPdf(action: "save" | "open") {
    if (layout.error !== null || disabled || abort.current) return;
    const controller = new AbortController();
    abort.current = controller;
    askPrint(false);
    setNotice(undefined);
    setProgress("Etiketten werden vorbereitet …");
    try {
      const result = await output(
        action,
        ids,
        template,
        layout,
        metrics,
        controller.signal,
        setProgress,
      );
      if (result !== "cancelled")
        setNotice({
          error: false,
          message:
            result === "saved"
              ? "PDF gespeichert."
              : result === "printed"
                ? "Druckauftrag übergeben."
                : "PDF geöffnet. Wähle im Druckdialog „Tatsächliche Größe“ oder 100 %.",
        });
    } catch (e) {
      if (!controller.signal.aborted)
        setNotice({
          error: true,
          message: e instanceof Error ? e.message : String(e),
        });
    } finally {
      abort.current = null;
      setProgress("");
    }
  }
  const total = ids.length * sheet.copies;
  const sameGap = Object.is(sheet.gapX, sheet.gapY);
  const format =
    sheet.format === "custom" ? "Eigenes Format" : "DIN " + sheet.format;
  return (
    <>
      {notice && (
        <div role={notice.error ? "alert" : "status"} className="labelNote">
          {notice.message}
          <Button
            size="small"
            appearance="subtle"
            icon={<Dismiss16Regular />}
            aria-label="Hinweis schließen"
            onClick={() => setNotice(undefined)}
          />
        </div>
      )}
      <div className="labelBody printBody">
        <aside className="labelPanel scroll">
          <div className="labelGroup">
            <div className="designChoice">
              <label className="labelSize">
                Design
                <select
                  value={designKey(draft)}
                  onChange={(e) => select(e.target.value)}
                >
                  {designs.map((d) => (
                    <option key={designKey(d)} value={designKey(d)}>
                      {d.name ?? d.design.preset}
                    </option>
                  ))}
                </select>
              </label>
              <Button
                icon={<Edit20Regular />}
                appearance="subtle"
                title="Design bearbeiten"
                aria-label="Design bearbeiten"
                disabled={layout.error !== null}
                onClick={() => edit(active, currentSize)}
              />
            </div>
            <label className="labelSize">
              Anordnung
              <select
                value={mode}
                onChange={(e) => {
                  setMode(e.target.value as Packing);
                  showSettings(e.target.value === "manual");
                  setZoom(false);
                }}
              >
                {(["cut", "paper", "manual"] as const).map((key) => {
                  const plan = plans[key];
                  return (
                    <option key={key} value={key}>
                      {modes[key]}
                      {plan.error === null && key !== "manual"
                        ? " · " + pagesText(plan.pages)
                        : ""}
                    </option>
                  );
                })}
              </select>
            </label>
            <div className="sheetChoice">
              <span>
                {format}
                {layout.error === null
                  ? " · " +
                    (layout.width > layout.height ? "Querformat" : "Hochformat")
                  : ""}
              </span>
              <Button
                size="small"
                appearance="subtle"
                icon={<Settings20Regular />}
                aria-expanded={settings}
                onClick={() => showSettings(!settings)}
              >
                {settings ? "Schließen" : "Blatt & Druck"}
              </Button>
            </div>
          </div>
          {settings && (
            <PaperControls
              template={template}
              manual={manual}
              change={(patch) => {
                if (patch.sheet) setSheet(patch.sheet);
                if (patch.marks !== undefined) setMarks(patch.marks);
              }}
            />
          )}
          {settings && (
            <div className="labelGroup">
              <Button appearance="subtle" onClick={() => askReset(true)}>
                Druckeinstellungen zurücksetzen
              </Button>
            </div>
          )}
          {manual && !settings && (
            <div className="labelGroup">
              <h2>
                {mm(sheet.width)} × {mm(sheet.height)} mm
              </h2>
              <p>
                Wähle auf Blatt 1 den ersten freien Platz aus. Für
                unterschiedliche Größen wechsle zur automatischen Anordnung.
              </p>
            </div>
          )}
          {!manual && (
            <>
              <div className="labelGroup sizeGroup">
                <div className="sizeDefaults">
                  <BoxSize
                    label="Standardgröße"
                    sheet={sheet}
                    resize={(w, h) => {
                      setCustom(false);
                      changeSize(w, h);
                    }}
                    custom={() => setCustom(true)}
                  />
                  {sameGap ? (
                    <Numeric
                      label="Abstand"
                      sheet
                      value={sheet.gapX}
                      change={(gap) =>
                        setSheet({ ...sheet, gapX: gap, gapY: gap })
                      }
                    />
                  ) : (
                    <label className="labelSize">
                      Abstand
                      <Button onClick={() => showSettings(true)}>
                        {mm(sheet.gapX)} × {mm(sheet.gapY)} mm
                      </Button>
                    </label>
                  )}
                </div>
                {custom && (
                  <div className="labelPair">
                    <Numeric
                      label="Breite"
                      sheet
                      value={sheet.width}
                      change={(w) => changeSize(w, sheet.height)}
                    />
                    <Numeric
                      label="Höhe"
                      sheet
                      value={sheet.height}
                      change={(h) => changeSize(sheet.width, h)}
                    />
                  </div>
                )}
                <div className="tools">
                  <h2>Größe je Stufe</h2>
                  {sizes.size > 0 && (
                    <Button
                      size="small"
                      appearance="subtle"
                      onClick={() => askClear(true)}
                    >
                      Alle zurücksetzen
                    </Button>
                  )}
                </div>
              </div>
              <SizeList
                ids={ids}
                sheet={sheet}
                sizes={sizes}
                assign={assign}
                active={active}
                focus={focus}
              />
            </>
          )}
        </aside>
        <div className="labelWork">
          <div className="labelBar printBar">
            <h2>Druckvorschau</h2>
            <Button
              appearance="subtle"
              size="small"
              disabled={!!previewError}
              icon={zoom ? <TableSimple20Regular /> : <ZoomIn20Regular />}
              onClick={() => setZoom(!zoom)}
            >
              {zoom ? "Bogen" : "Einzelansicht"}
            </Button>
            <Button
              disabled={disabled}
              icon={<DocumentPdf20Regular />}
              onClick={() => exportPdf("save")}
            >
              PDF speichern
            </Button>
            <Button
              appearance="primary"
              icon={<Print20Regular />}
              disabled={disabled}
              onClick={() =>
                layout.error === null && layout.pages > 5
                  ? askPrint(true)
                  : exportPdf("open")
              }
            >
              Drucken …
            </Button>
          </div>
          {previewError || layout.error !== null ? (
            <div className="empty" role="alert">
              {previewError}
              {manual && sizes.size > 0 ? (
                <Button onClick={() => askClear(true)}>
                  Einzelgrößen zurücksetzen
                </Button>
              ) : (
                !manual &&
                !settings && (
                  <Button onClick={() => showSettings(true)}>
                    Blatt anpassen
                  </Button>
                )
              )}
            </div>
          ) : !labels.length ? (
            <Spinner label="Vorschau wird geladen …" />
          ) : (
            <>
              <div className="previewNavigation">
                <span>
                  {zoom
                    ? mm(currentSize.width) +
                      " × " +
                      mm(currentSize.height) +
                      " mm"
                    : number(total) +
                      (total === 1 ? " Etikett" : " Etiketten") +
                      " · " +
                      pagesText(layout.pages)}
                </span>
                <Pager
                  page={zoom ? active : index}
                  count={zoom ? ids.length : layout.pages}
                  label={zoom ? "Stufe" : "Blatt"}
                  go={(n) => {
                    if (zoom) focus(n);
                    else {
                      setPage(n);
                      focus(layout.page(n)[0].index);
                    }
                  }}
                />
              </div>
              {zoom ? (
                <div className="labelStage">
                  <div
                    className="labelPaper"
                    style={{
                      width: `min(100cqw, ${(100 * currentSize.width) / currentSize.height}cqh, 780px)`,
                      aspectRatio: currentSize.width / currentSize.height,
                      background: draft.design.paper,
                    }}
                  >
                    <svg
                      viewBox={`0 0 ${currentSize.width} ${currentSize.height}`}
                      role="img"
                      aria-label="Einzelansicht"
                    >
                      <Artwork
                        marks={labels[0].marks}
                        logo={draft.design.logo}
                      />
                    </svg>
                  </div>
                </div>
              ) : (
                <PrintPreview
                  template={template}
                  layout={layout}
                  index={index}
                  first={first}
                  labels={labels}
                  active={active}
                  focus={focus}
                  start={(start) => setSheet({ ...sheet, start })}
                />
              )}
              <div className="labelSummary" aria-live="polite">
                <span>
                  {number(ids.length)} {selected ? "ausgewählt" : "Treffer"} ·{" "}
                  {layout.mixed
                    ? "Gemischte Anordnung"
                    : number(layout.capacity) + " pro Blatt"}
                </span>
                <TinyText labels={labels} />
                {mode === "cut" && savings > 0 ? (
                  <Button size="small" onClick={() => setMode("paper")}>
                    {savings} Blatt sparen
                  </Button>
                ) : (
                  <small>
                    {manual
                      ? "Erster freier Platz auf Blatt 1 per Klick"
                      : "Druckgröße 100 %"}
                  </small>
                )}
              </div>
            </>
          )}
        </div>
      </div>
      {reset && (
        <Confirm
          title="Druckeinstellungen zurücksetzen?"
          text="Zurück zu DIN A4, 3 mm Abstand und einer Kopie pro Stufe. Die Größen und das Design bleiben erhalten."
          action="Zurücksetzen"
          cancel={() => askReset(false)}
          accept={() => {
            askReset(false);
            setMode("cut");
            setSheet({
              ...orderSheet,
              width: sheet.width > 0 ? sheet.width : orderSheet.width,
              height: sheet.height > 0 ? sheet.height : orderSheet.height,
            });
            setPage(0);
            setMarks(true);
            showSettings(false);
          }}
        />
      )}
      {clear && (
        <Confirm
          title="Einzelgrößen zurücksetzen?"
          text={
            "Alle Stufen erhalten die Standardgröße " +
            mm(sheet.width) +
            " × " +
            mm(sheet.height) +
            " mm."
          }
          action="Zurücksetzen"
          accept={() => {
            setSizes(new Map());
            askClear(false);
          }}
          cancel={() => askClear(false)}
        />
      )}
      {confirm && layout.error === null && (
        <Confirm
          title="Großen Druckauftrag öffnen?"
          text={
            number(total) +
            " Etiketten auf " +
            number(layout.pages) +
            " Blättern. Prüfe im Druckdialog die gewünschte Seitenzahl."
          }
          action="Zum Druckdialog"
          accept={() => exportPdf("open")}
          cancel={() => askPrint(false)}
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
    </>
  );
}
