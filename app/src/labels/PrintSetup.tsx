import { t } from "../i18n.ts";
import { useEffect, useMemo, useRef, useState } from "react";
import { Button, Spinner, Select } from "@fluentui/react-components";
import {
  Delete20Regular,
  Add20Regular,
  Edit20Regular,
  Settings20Regular,
  Dismiss16Regular,
  ZoomIn20Regular,
  TableSimple20Regular,
} from "@fluentui/react-icons";
import { number, request, useQuery, type LabelRow } from "../api";
import { Confirm } from "../shared";
import { Artwork, PrintPreview } from "./Artwork";
import { BoxSize, Numeric, PaperControls, mm } from "./Controls";
import { drawLabel } from "./design";
import type { Metrics } from "./fonts";
import { labelLayouts } from "./preflight";
import { specimen } from "./specimen";
import { rulerMarks } from "./cuts";
import { PrintActions } from "./PrintActions";
import { PaperProfiles } from "./PaperProfiles";
import { planSheet, type Packing } from "./packing";
import { type SheetLayout } from "./sheet";
import { SizeList } from "./SizeList";
import { designKey, designName, type Draft } from "./templates";
import { Pager, TinyText } from "./UI";
import {
  orderSheet,
  formats,
  printPreferences,
  savePreferences,
  sameSize,
  validSettings,
  validSize,
  restoreSizes,
  type Size,
  type Order,
  type Job,
} from "./order";

type Props = {
  job: Job;
  initialId: number | null;
  changeJob: (job: Job) => void;
  warn: (message: string) => void;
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
  job,
  initialId,
  changeJob,
  warn,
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
  const { ids } = job;
  const [prefs] = useState(printPreferences);
  const initial = order ?? prefs.last;
  const [sheet, setSheet] = useState(initial.sheet);
  const [marks, setMarks] = useState(initial.marks);
  const [ruler, setRuler] = useState(initial.ruler);
  const [mode, setMode] = useState<Packing>(initial.mode);
  const [profiles, setProfiles] = useState(prefs.profiles);
  const [savedSizes, saveSizes] = useState(prefs.sizes);
  const [uniform, setUniform] = useState(false);
  const saved = useMemo(() => restoreSizes(ids, job), [ids, job]);
  const sizes = useMemo(
    () => (mode === "manual" && uniform ? new Map<number, Size>() : saved),
    [mode, uniform, saved],
  );
  const [writing, setWriting] = useState(false);
  const [remove, askRemove] = useState<number[]>();
  const [active, focus] = useState(() =>
    Math.max(0, ids.indexOf(initialId ?? order?.activeId ?? ids[0])),
  );
  const [page, setPage] = useState(0);
  const [zoom, setZoom] = useState(false);
  const [custom, setCustom] = useState(
    !formats(savedSizes).some((item) => sameSize(sheet, item)),
  );
  const [settings, showSettings] = useState(initial.mode === "manual");
  const [clear, askClear] = useState(false);
  const [reset, askReset] = useState(false);
  const [notice, setNotice] = useState<{ error: boolean; message: string }>();
  const pending = useRef(false);
  function report(message: string, error = false) {
    setNotice(message ? { message, error } : undefined);
  }
  const manual = mode === "manual";
  const template = useMemo(
    () => ({ sheet, design: draft.design, marks, ruler }),
    [sheet, draft, marks, ruler],
  );
  const plans = useMemo(
    () => ({
      cut: planSheet(sheet, ids.length, "cut", saved),
      paper: planSheet(sheet, ids.length, "paper", saved),
      manual: planSheet(sheet, ids.length, "manual", sizes),
    }),
    [ids, sheet, sizes, saved],
  );
  const layout = plans[mode];
  const printSettings = useMemo(
    () => ({ sheet, mode, marks, ruler }),
    [sheet, mode, marks, ruler],
  );
  const lastValid = useRef(prefs.last);
  useEffect(() => {
    if (validSettings(printSettings)) lastValid.current = printSettings;
    try {
      savePreferences({ last: lastValid.current, profiles, sizes: savedSizes });
    } catch {
      warn(
        t(
          "Druckeinstellungen konnten auf diesem Gerät nicht gespeichert werden.",
          "Could not save print settings on this device.",
        ),
      );
    }
  }, [printSettings, profiles, savedSizes, warn]);
  useEffect(() => {
    if (layout.error === null)
      keep({
        ...printSettings,
        design: designKey(draft),
        activeId: ids[active],
      });
  }, [printSettings, draft, active, ids, keep, layout]);
  const canMeasure =
    layout.error === null && rulerMarks(sheet, layout).length > 0;
  const content = (field: "provenance" | "caption") =>
    draft.design.items.find((i) => i.visible && i.field === field)?.text.trim();
  const owner = content("provenance");
  const footer = content("caption");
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
  const { data, error } = useQuery<LabelRow[]>(
    "labelRows",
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
  const previewMode = zoom
    ? t("Bogen", "Sheet")
    : t("Einzelansicht", "Single label");
  const selectedOwner = !previewError && data?.[active - first]?.provenance;
  const uniformPossible =
    manual &&
    !uniform &&
    !!saved.size &&
    layout.error !== null &&
    planSheet(sheet, ids.length, "manual").error === null;
  const disabled = writing || !!previewError || !labels.length;
  const changeSize = (width: number, height: number) =>
    setSheet({ ...sheet, width, height, start: 1 });
  async function changeEntries(
    entries: number[],
    size: Size | null | "remove",
  ) {
    if (!entries.length || pending.current) return;
    pending.current = true;
    setWriting(true);
    try {
      const byId = new Map(job.byId);
      if (size === "remove") {
        await request("changeLabelQueue", { ids: entries, remove: true });
        const removed = new Set(entries);
        const remaining = ids.filter((id) => !removed.has(id));
        for (const id of entries) byId.delete(id);
        const position = remaining.indexOf(ids[active]);
        focus(
          position >= 0
            ? position
            : Math.max(0, Math.min(active, remaining.length - 1)),
        );
        changeJob({ ids: remaining, byId });
      } else {
        await request("assignLabelSize", { ids: entries, size });
        for (const id of entries) {
          if (size) byId.set(id, size);
          else byId.delete(id);
        }
        changeJob({ ids, byId });
      }
      report("");
    } catch (reason) {
      report(String(reason), true);
    } finally {
      pending.current = false;
      setWriting(false);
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
                <Select
                  value={designKey(draft)}
                  onChange={(e) => select(e.target.value)}
                >
                  {designs.map((d) => (
                    <option key={designKey(d)} value={designKey(d)}>
                      {designName(d)}
                    </option>
                  ))}
                </Select>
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
            {(owner !== undefined || footer) && (
              <div className="printContent">
                {owner !== undefined && (
                  <div data-fixed={!!owner || undefined}>
                    <strong>
                      {owner
                        ? t("Vorbesitz für alle", "Owner on all labels")
                        : t("Vorbesitz", "Previous owner")}
                    </strong>{" "}
                    {owner || selectedOwner || t("je Stufe", "per specimen")}
                  </div>
                )}
                {footer && (
                  <div>
                    <strong>{t("Fußzeile", "Footer")}</strong> {footer}
                  </div>
                )}
              </div>
            )}
            <label className="labelSize">
              {t("Anordnung", "Layout")}
              <Select
                value={mode}
                onChange={(e) => {
                  setMode(e.target.value as Packing);
                  setUniform(false);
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
              </Select>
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
          {ruler && !settings && !canMeasure && layout.error === null && (
            <div className="labelGroup">
              <small role="alert">
                {t(
                  "Kein Rand für den 50-mm-Kontrollstrich.",
                  "No room for the 50 mm scale check.",
                )}
              </small>
            </div>
          )}
          {settings && (
            <PaperProfiles
              settings={printSettings}
              profiles={profiles}
              change={setProfiles}
              apply={(profile) => {
                setSheet(profile.sheet);
                setMode(profile.mode);
                setMarks(profile.marks);
                setRuler(profile.ruler);
                setUniform(false);
                setCustom(
                  !formats(savedSizes).some((item) =>
                    sameSize(profile.sheet, item),
                  ),
                );
                setPage(0);
              }}
            />
          )}
          {settings && (
            <PaperControls
              sizes={savedSizes}
              canMeasure={canMeasure}
              template={template}
              manual={manual}
              change={(patch) => {
                if (patch.sheet) setSheet(patch.sheet);
                if (patch.marks !== undefined) setMarks(patch.marks);
                if (patch.ruler !== undefined) setRuler(patch.ruler);
              }}
            />
          )}
          {settings && (
            <div className="labelGroup">
              {savedSizes.length > 0 && (
                <>
                  <h2>{t("Eigene Dosenformate", "Custom box sizes")}</h2>
                  {savedSizes.map((item, i) => (
                    <div className="sheetChoice" key={i}>
                      {mm(item.width)} × {mm(item.height)} mm
                      <Button
                        size="small"
                        appearance="subtle"
                        icon={<Delete20Regular />}
                        title={t(
                          "Aus den Formaten entfernen",
                          "Remove from saved sizes",
                        )}
                        aria-label={
                          t("Format entfernen", "Remove size") +
                          " " +
                          mm(item.width) +
                          " × " +
                          mm(item.height)
                        }
                        onClick={() => {
                          saveSizes(savedSizes.filter((a) => a !== item));
                          if (sameSize(item, sheet)) setCustom(true);
                        }}
                      />
                    </div>
                  ))}
                </>
              )}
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
                    sizes={savedSizes}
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
                {custom &&
                  validSize(sheet) &&
                  !formats(savedSizes).some((item) =>
                    sameSize(item, sheet),
                  ) && (
                    <Button
                      size="small"
                      appearance="subtle"
                      icon={<Add20Regular />}
                      onClick={() => {
                        saveSizes([
                          ...savedSizes,
                          { width: sheet.width, height: sheet.height },
                        ]);
                        setCustom(false);
                      }}
                    >
                      {t("Als Dosenformat speichern", "Save as box size")}
                    </Button>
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
            </>
          )}
          {manual && uniform && (
            <div className="labelGroup">
              <small>
                {t(
                  "Alle Stufen verwenden nur für diesen Bogen das Rastermaß. Gespeicherte Formate bleiben erhalten.",
                  "All specimens use this sheet’s slot size. Saved sizes are unchanged.",
                )}
              </small>
              <Button size="small" onClick={() => setUniform(false)}>
                {t("Gespeicherte Größen verwenden", "Use saved sizes")}
              </Button>
            </div>
          )}
          <SizeList
            key={ids.length}
            ids={ids}
            sheet={sheet}
            sizes={sizes}
            savedSizes={savedSizes}
            manual={manual}
            writing={writing}
            assign={changeEntries}
            remove={askRemove}
            active={active}
            focus={focus}
          />
        </aside>
        <div className="labelWork">
          <div className="labelBar printBar">
            <h2>{t("Druckvorschau", "Print preview")}</h2>
            <Button
              appearance="subtle"
              size="small"
              disabled={!!previewError}
              aria-label={previewMode}
              title={previewMode}
              icon={zoom ? <TableSimple20Regular /> : <ZoomIn20Regular />}
              onClick={() => setZoom(!zoom)}
            >
              <span className="previewModeText">{previewMode}</span>
            </Button>
            <PrintActions
              layout={layout}
              ids={ids}
              template={template}
              metrics={metrics}
              disabled={disabled}
              jump={(indexToShow) => {
                focus(indexToShow);
                setZoom(true);
              }}
              report={report}
            />
          </div>
          {previewError || layout.error !== null ? (
            <div className="empty" role="alert">
              {previewError}
              {uniformPossible ? (
                <Button onClick={() => setUniform(true)}>
                  {t(
                    "Nur für diesen Bogen vereinheitlichen",
                    "Use one size for this sheet only",
                  )}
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
                  {ids.length === 1
                    ? t("Stufe", "specimen")
                    : t("Stufen", "specimens")}{" "}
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
            setRuler(false);
            setUniform(false);
            showSettings(false);
          }}
        />
      )}
      {clear && (
        <Confirm
          title={t("Einzelgrößen zurücksetzen?", "Reset individual sizes?")}
          text={t(
            `Die gespeicherten Dosenmaße aller Stufen in dieser Liste werden gelöscht. Sie verwenden dann die Standardgröße ${mm(sheet.width)} × ${mm(sheet.height)} mm.`,
            `Saved box sizes for every specimen in this list will be cleared. They will use the default size of ${mm(sheet.width)} × ${mm(sheet.height)} mm.`,
          )}
          action={t("Zurücksetzen", "Reset")}
          accept={() => {
            void changeEntries(ids, null);
            askClear(false);
          }}
          cancel={() => askClear(false)}
        />
      )}
      {remove && (
        <Confirm
          title={
            remove.length === ids.length
              ? t("Etikettenliste leeren?", "Clear label list?")
              : t(
                  "Aus der Etikettenliste entfernen?",
                  "Remove from label list?",
                )
          }
          text={
            number(remove.length) +
            " " +
            (remove.length === 1
              ? t("Stufe", "specimen")
              : t("Stufen", "specimens")) +
            " · " +
            t(
              "Stufen und gespeicherte Maße bleiben in der Sammlung.",
              "Specimens and saved box sizes stay in your collection.",
            )
          }
          action={t("Entfernen", "Remove")}
          cancel={() => askRemove(undefined)}
          accept={() => {
            void changeEntries(remove, "remove");
            askRemove(undefined);
          }}
        />
      )}
    </>
  );
}
