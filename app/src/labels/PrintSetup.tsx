import { t } from "../i18n.ts";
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
import { designKey, designName, type Draft } from "./templates";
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
const pagesText = (n: number) =>
  number(n) + (n === 1 ? t(" Blatt", " sheet") : t(" Blätter", " sheets"));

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
  const modes = {
    cut: t("Gerade Schnitte", "Straight cuts"),
    paper: t("Papier sparen", "Save paper"),
    manual: t("Vorgestanzter Bogen", "Pre-cut sheet"),
  } as const;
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
      ? t(
          "Die Sammlung hat sich geändert. Wähle die Stufen erneut aus.",
          "The collection has changed. Select the specimens again.",
        )
      : undefined);
  const labels = useMemo(() => {
    if (previewError || !data) return [];
    const layoutFor = labelLayouts(template);
    return data.map((entry, i) => {
      const { template: sized, boxes } = layoutFor(
        sizes.get(first + i) ?? sheet,
      );
      return drawLabel(sized, boxes, specimen(entry), metrics.measure);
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
    setProgress(t("Etiketten werden vorbereitet …", "Preparing labels …"));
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
              ? t("PDF gespeichert.", "PDF saved.")
              : result === "printed"
                ? t("Druckauftrag übergeben.", "Print job submitted.")
                : t(
                    "PDF geöffnet. Wähle im Druckdialog „Tatsächliche Größe“ oder 100 %.",
                    "PDF opened. Choose “Actual size” or 100% in the print dialog.",
                  ),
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
    sheet.format === "custom"
      ? t("Eigenes Format", "Custom size")
      : "DIN " + sheet.format;
  return (
    <>
      {notice && (
        <div role={notice.error ? "alert" : "status"} className="labelNote">
          {notice.message}
          <Button
            size="small"
            appearance="subtle"
            icon={<Dismiss16Regular />}
            aria-label={t("Hinweis schließen", "Dismiss message")}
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
                      {designName(d)}
                    </option>
                  ))}
                </select>
              </label>
              <Button
                icon={<Edit20Regular />}
                appearance="subtle"
                title={t("Design bearbeiten", "Edit design")}
                aria-label={t("Design bearbeiten", "Edit design")}
                disabled={layout.error !== null}
                onClick={() => edit(active, currentSize)}
              />
            </div>
            <label className="labelSize">
              {t("Anordnung", "Layout")}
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
                    (layout.width > layout.height
                      ? t("Querformat", "Landscape")
                      : t("Hochformat", "Portrait"))
                  : ""}
              </span>
              <Button
                size="small"
                appearance="subtle"
                icon={<Settings20Regular />}
                aria-expanded={settings}
                onClick={() => showSettings(!settings)}
              >
                {settings
                  ? t("Schließen", "Close")
                  : t("Blatt & Druck", "Paper & printing")}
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
                {t("Druckeinstellungen zurücksetzen", "Reset print settings")}
              </Button>
            </div>
          )}
          {manual && !settings && (
            <div className="labelGroup">
              <h2>
                {mm(sheet.width)} × {mm(sheet.height)} mm
              </h2>
              <p>
                {t(
                  "Wähle auf Blatt 1 den ersten freien Platz aus. Für unterschiedliche Größen wechsle zur automatischen Anordnung.",
                  "Select the first available slot on sheet 1. To use different sizes, switch to an automatic layout.",
                )}
              </p>
            </div>
          )}
          {!manual && (
            <>
              <div className="labelGroup sizeGroup">
                <div className="sizeDefaults">
                  <BoxSize
                    label={t("Standardgröße", "Default size")}
                    sheet={sheet}
                    resize={(w, h) => {
                      setCustom(false);
                      changeSize(w, h);
                    }}
                    custom={() => setCustom(true)}
                  />
                  {sameGap ? (
                    <Numeric
                      label={t("Abstand", "Spacing")}
                      sheet
                      value={sheet.gapX}
                      change={(gap) =>
                        setSheet({ ...sheet, gapX: gap, gapY: gap })
                      }
                    />
                  ) : (
                    <label className="labelSize">
                      {t("Abstand", "Spacing")}
                      <Button onClick={() => showSettings(true)}>
                        {mm(sheet.gapX)} × {mm(sheet.gapY)} mm
                      </Button>
                    </label>
                  )}
                </div>
                {custom && (
                  <div className="labelPair">
                    <Numeric
                      label={t("Breite", "Width")}
                      sheet
                      value={sheet.width}
                      change={(w) => changeSize(w, sheet.height)}
                    />
                    <Numeric
                      label={t("Höhe", "Height")}
                      sheet
                      value={sheet.height}
                      change={(h) => changeSize(sheet.width, h)}
                    />
                  </div>
                )}
                <div className="tools">
                  <h2>{t("Größe je Stufe", "Size by specimen")}</h2>
                  {sizes.size > 0 && (
                    <Button
                      size="small"
                      appearance="subtle"
                      onClick={() => askClear(true)}
                    >
                      {t("Alle zurücksetzen", "Reset all")}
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
            <h2>{t("Druckvorschau", "Print preview")}</h2>
            <Button
              appearance="subtle"
              size="small"
              disabled={!!previewError}
              icon={zoom ? <TableSimple20Regular /> : <ZoomIn20Regular />}
              onClick={() => setZoom(!zoom)}
            >
              {zoom ? t("Bogen", "Sheet") : t("Einzelansicht", "Single label")}
            </Button>
            <Button
              disabled={disabled}
              icon={<DocumentPdf20Regular />}
              onClick={() => exportPdf("save")}
            >
              {t("PDF speichern", "Save PDF")}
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
              {t("Drucken …", "Print …")}
            </Button>
          </div>
          {previewError || layout.error !== null ? (
            <div className="empty" role="alert">
              {previewError}
              {manual && sizes.size > 0 ? (
                <Button onClick={() => askClear(true)}>
                  {t("Einzelgrößen zurücksetzen", "Reset individual sizes")}
                </Button>
              ) : (
                !manual &&
                !settings && (
                  <Button onClick={() => showSettings(true)}>
                    {t("Blatt anpassen", "Adjust sheet")}
                  </Button>
                )
              )}
            </div>
          ) : !labels.length ? (
            <Spinner
              label={t("Vorschau wird geladen …", "Loading preview …")}
            />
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
                      (total === 1
                        ? t(" Etikett", " label")
                        : t(" Etiketten", " labels")) +
                      " · " +
                      pagesText(layout.pages)}
                </span>
                <Pager
                  page={zoom ? active : index}
                  count={zoom ? ids.length : layout.pages}
                  label={zoom ? t("Stufe", "Specimen") : t("Blatt", "Sheet")}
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
                      aria-label={t("Einzelansicht", "Single label")}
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
                  {number(ids.length)}{" "}
                  {selected
                    ? t("ausgewählt", "selected")
                    : t(
                        "Treffer",
                        ids.length === 1 ? "result" : "results",
                      )}{" "}
                  ·{" "}
                  {layout.mixed
                    ? t("Gemischte Anordnung", "Mixed layout")
                    : number(layout.capacity) + t(" pro Blatt", " per sheet")}
                </span>
                <TinyText labels={labels} />
                {mode === "cut" && savings > 0 ? (
                  <Button size="small" onClick={() => setMode("paper")}>
                    {t(
                      `${number(savings)} Blatt sparen`,
                      `Save ${pagesText(savings)}`,
                    )}
                  </Button>
                ) : (
                  <small>
                    {manual
                      ? t(
                          "Erster freier Platz auf Blatt 1 per Klick",
                          "Click the first available slot on sheet 1",
                        )
                      : t("Druckgröße 100 %", "Print at 100%")}
                  </small>
                )}
              </div>
            </>
          )}
        </div>
      </div>
      {reset && (
        <Confirm
          title={t("Druckeinstellungen zurücksetzen?", "Reset print settings?")}
          text={t(
            "Zurück zu DIN A4, 3 mm Abstand und einer Kopie pro Stufe. Die Größen und das Design bleiben erhalten.",
            "Return to A4, 3 mm spacing and one copy per specimen. Label sizes and the design will stay the same.",
          )}
          action={t("Zurücksetzen", "Reset")}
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
          title={t("Einzelgrößen zurücksetzen?", "Reset individual sizes?")}
          text={t(
            `Alle Stufen erhalten die Standardgröße ${mm(sheet.width)} × ${mm(sheet.height)} mm.`,
            `All specimens will use the default size of ${mm(sheet.width)} × ${mm(sheet.height)} mm.`,
          )}
          action={t("Zurücksetzen", "Reset")}
          accept={() => {
            setSizes(new Map());
            askClear(false);
          }}
          cancel={() => askClear(false)}
        />
      )}
      {confirm && layout.error === null && (
        <Confirm
          title={t("Großen Druckauftrag öffnen?", "Open a large print job?")}
          text={t(
            `${number(total)} Etiketten auf ${number(layout.pages)} Blättern. Prüfe im Druckdialog die gewünschte Seitenzahl.`,
            `${number(total)} labels on ${pagesText(layout.pages)}. Check the page count in the print dialog.`,
          )}
          action={t("Zum Druckdialog", "Open print dialog")}
          accept={() => exportPdf("open")}
          cancel={() => askPrint(false)}
        />
      )}
      {progress && (
        <Modal
          label={t("PDF wird erstellt", "Creating PDF")}
          close={() => abort.current?.abort()}
        >
          <Spinner label={progress} />
          <div className="tools">
            <Button onClick={() => abort.current?.abort()}>
              {t("Abbrechen", "Cancel")}
            </Button>
          </div>
        </Modal>
      )}
    </>
  );
}
