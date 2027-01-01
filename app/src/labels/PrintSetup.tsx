import { t } from "../i18n.ts";
import { type ReactNode, useEffect, useMemo, useRef, useState } from "react";
import { Button, Spinner } from "@fluentui/react-components";
import {
  Dismiss16Regular,
  ZoomIn20Regular,
  TableSimple20Regular,
  Settings20Regular,
  List20Regular,
  LeafOne20Regular,
  Warning20Regular,
  ErrorCircle20Regular,
  ChevronRight20Regular,
} from "@fluentui/react-icons";
import { number, request } from "../api";
import type { MineralEdits } from "../mineralEdits";
import { missingFields, usedFields, type LabelFields } from "./customText";
import { useLabelRows } from "./output";
import { Confirm } from "../shared";
import { LabelProof, PrintPreview, SheetLocator } from "./Artwork";
import { mm } from "./Controls";
import { drawLabel, usesPhoto } from "./design";
import type { Metrics } from "./fonts";
import { inspectLabel, labelLayouts } from "./preflight";
import { localSpecimen } from "./specimen";
import { PrintActions } from "./PrintActions";
import { PrintOptions } from "./PrintOptions";
import { SpecimenPicker } from "./SpecimenPicker";
import { locate, planSheet } from "./packing";
import { SizeList } from "./SizeList";
import { designKey, type Draft } from "./templates";
import { Pager, pagesText } from "./UI";
import {
  orderSheet,
  printPreferences,
  savePreferences,
  validSettings,
  restoreSizes,
  type Size,
  type PrintSettings,
  type Order,
  type Job,
} from "./order";

type Props = {
  fields: LabelFields;
  mineralEdits: MineralEdits;
  navigation: ReactNode;
  collection: () => void;
  openSpecimen: (id: number) => void;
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

export default function PrintSetup({
  fields,
  mineralEdits,
  navigation,
  collection,
  openSpecimen,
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
  const { ids } = job;
  const [prefs] = useState(printPreferences);
  const [printSettings, setPrintSettings] = useState<PrintSettings>(() => {
    const initial = order ?? prefs.last;
    return {
      sheet: initial.sheet,
      marks: initial.marks,
      ruler: initial.ruler,
      mode: initial.mode,
    };
  });
  const { sheet, mode, marks, ruler } = printSettings;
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
  const [zoom, setZoom] = useState(
    !!order?.single && initialId === order.activeId,
  );
  const [adding, add] = useState(false);
  const [options, showOptions] = useState(false);
  const [settings, openPaper] = useState(false);
  function showSettings(open: boolean) {
    showOptions(true);
    openPaper(open);
  }
  function apply({
    sheet: paper,
    marks: cuts,
    ruler: scale,
    mode: next,
  }: PrintSettings) {
    setPrintSettings({ sheet: paper, marks: cuts, ruler: scale, mode: next });
    if (next === "manual") showSettings(true);
    setPage(0);
    setUniform(false);
    setZoom(false);
  }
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
        single: zoom,
      });
  }, [printSettings, draft, active, ids, keep, layout, zoom]);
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
  const selectedFields = useMemo(
    () => usedFields([draft.design], fields),
    [draft.design, fields],
  );
  const { data, error, photos } = useLabelRows(
    layout.error ? null : visible,
    selectedFields,
    usesPhoto(draft.design),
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
      return drawLabel(
        sized,
        boxes,
        localSpecimen(entry, selectedFields, mineralEdits, photos?.[i]),
        metrics.measure,
      );
    });
  }, [
    data,
    photos,
    template,
    metrics,
    sizes,
    sheet,
    first,
    previewError,
    selectedFields,
    mineralEdits,
  ]);
  const issues = useMemo(() => {
    return labels
      .map((label, i) =>
        inspectLabel(label, job.rows[first + i], metrics, first + i, index),
      )
      .filter((issue) => issue !== undefined);
  }, [labels, job.rows, first, index, metrics]);
  const issue = issues.find((item) => item.index === active) ?? issues[0];
  const currentSize = sizes.get(active) ?? sheet;
  function inspect(indexToShow: number) {
    focus(indexToShow);
    setZoom(true);
    showOptions(false);
  }
  const selectedOwner = previewError
    ? undefined
    : data?.[active - first]?.provenance;
  const uniformPossible =
    manual &&
    !uniform &&
    !!saved.size &&
    layout.error !== null &&
    planSheet(sheet, ids.length, "manual").error === null;
  const disabled = writing || !!previewError || !labels.length;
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
        changeJob({
          ids: remaining,
          byId,
          rows: job.rows.filter((row) => !removed.has(row.id)),
        });
      } else {
        await request("assignLabelSize", { ids: entries, size });
        for (const id of entries) {
          if (size) byId.set(id, size);
          else byId.delete(id);
        }
        changeJob({ ...job, byId });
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
  return (
    <>
      {missingFields(draft.design, fields) >= 0 && (
        <output className="labelNote">
          {t(
            "Nicht zugeordnete Felder bleiben beim Drucken leer.",
            "Unlinked fields will be blank when printed.",
          )}
          <Button size="small" onClick={() => edit(active, currentSize)}>
            {t("Design bearbeiten", "Edit design")}
          </Button>
        </output>
      )}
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
      <div className="labelHeading studioHeading">
        {navigation}
        <div className="printBar">
          <PrintActions
            fields={selectedFields}
            mineralEdits={mineralEdits}
            layout={layout}
            ids={ids}
            template={template}
            metrics={metrics}
            disabled={disabled}
            jump={inspect}
            report={report}
          />
        </div>
      </div>
      <div className="labelBody printBody" data-options={options || undefined}>
        <div className="compactOptions">
          <div className="studioSwitch">
            <button
              type="button"
              className="plain"
              aria-pressed={!options}
              onClick={() => showOptions(false)}
            >
              <List20Regular />
              {t("Stufen", "Specimens")}
            </button>
            <button
              type="button"
              className="plain"
              aria-pressed={options}
              onClick={() => showOptions(true)}
            >
              <Settings20Regular />
              {t("Einstellungen", "Settings")}
            </button>
          </div>
        </div>
        <aside
          className="labelPanel queuePanel"
          aria-label={t("Etikettenliste", "Label list")}
        >
          <SizeList
            key={ids.length}
            job={job}
            sheet={sheet}
            sizes={sizes}
            savedSizes={savedSizes}
            manual={manual}
            writing={writing}
            assign={changeEntries}
            remove={askRemove}
            reset={() => askClear(true)}
            add={() => add(true)}
            active={active}
            focus={focus}
          />
        </aside>
        <div className="labelWork printWork">
          <div className="previewNavigation">
            <div className="studioSwitch">
              <button
                type="button"
                className="plain"
                aria-pressed={!zoom}
                aria-label={t("Bogen", "Sheet")}
                title={t("Bogen", "Sheet")}
                onClick={() => setZoom(false)}
              >
                <TableSimple20Regular />
                <span>{t("Bogen", "Sheet")}</span>
              </button>
              <button
                type="button"
                className="plain"
                aria-pressed={zoom}
                disabled={!!previewError}
                aria-label={t("Einzelansicht", "Single label")}
                title={t("Einzelansicht", "Single label")}
                onClick={() => setZoom(true)}
              >
                <ZoomIn20Regular />
                <span>{t("Etikett", "Label")}</span>
              </button>
            </div>
            {layout.error === null && (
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
            )}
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
                (!settings || !options) && (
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
              {zoom ? (
                <div className="labelStage">
                  <LabelProof
                    size={currentSize}
                    design={draft.design}
                    drawing={labels[0]}
                    label={t("Einzelansicht", "Single label")}
                  />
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
                  inspect={inspect}
                  start={(start) =>
                    setPrintSettings({
                      ...printSettings,
                      sheet: { ...sheet, start },
                    })
                  }
                />
              )}
              <div className="labelSummary" aria-live="polite">
                {zoom ? (
                  <>
                    <button
                      className="plain openSpecimen"
                      type="button"
                      onClick={() => openSpecimen(ids[active])}
                      disabled={writing}
                      title={t("Stufe öffnen", "Open specimen")}
                      aria-label={t("Stufe öffnen", "Open specimen")}
                    >
                      <strong>
                        {job.rows[active].mineral} {job.rows[active].code}
                      </strong>
                      <ChevronRight20Regular />
                    </button>
                    <span>
                      {mm(currentSize.width)} × {mm(currentSize.height)} mm
                    </span>
                  </>
                ) : (
                  <>
                    <span>
                      {number(total)}
                      {total === 1
                        ? t(" Etikett", " label")
                        : t(" Etiketten", " labels")}{" "}
                      · {pagesText(layout.pages)}
                    </span>
                    {mode === "cut" && savings > 0 ? (
                      <Button
                        size="small"
                        appearance="subtle"
                        icon={<LeafOne20Regular />}
                        onClick={() =>
                          apply({ ...printSettings, mode: "paper" })
                        }
                      >
                        {t(
                          `${number(savings)} Blatt sparen`,
                          `Save ${pagesText(savings)}`,
                        )}
                      </Button>
                    ) : (
                      <small>
                        {manual
                          ? t(
                              "Ersten freien Platz auf Blatt 1 anklicken",
                              "Click the first free slot on sheet 1",
                            )
                          : layout.mixed
                            ? t("Gemischte Anordnung", "Mixed layout")
                            : number(layout.capacity) +
                              t(" pro Blatt", " per sheet")}
                      </small>
                    )}
                  </>
                )}
                {issue && (
                  <div
                    className="previewIssue"
                    data-blocked={issue.blocked || undefined}
                  >
                    {issue.blocked ? (
                      <ErrorCircle20Regular />
                    ) : (
                      <Warning20Regular />
                    )}
                    {zoom ? (
                      <span>{issue.reasons.join(" · ")}</span>
                    ) : (
                      <button
                        type="button"
                        className="plain"
                        onClick={() => inspect(issue.index)}
                      >
                        <span>
                          {issues.length === 1
                            ? issue.name + " · " + issue.reasons[0]
                            : t(
                                `${number(issues.length)} Stufen auf diesem Blatt prüfen`,
                                `Review ${number(issues.length)} specimens on this sheet`,
                              )}
                        </span>
                        <ChevronRight20Regular />
                      </button>
                    )}
                  </div>
                )}
              </div>
            </>
          )}
          {manual && uniform && (
            <div className="uniformNote">
              <span>
                {t(
                  "Einheitliche Maße nur für diesen Bogen. Gespeicherte Größen bleiben erhalten.",
                  "One size for this sheet only. Saved sizes are unchanged.",
                )}
              </span>
              <Button size="small" onClick={() => setUniform(false)}>
                {t("Gespeicherte Größen verwenden", "Use saved sizes")}
              </Button>
            </div>
          )}
        </div>
        <PrintOptions
          draft={draft}
          designs={designs}
          select={select}
          edit={() => edit(active, currentSize)}
          selectedOwner={selectedOwner}
          printSettings={printSettings}
          plans={plans}
          settings={settings}
          showSettings={showSettings}
          profiles={profiles}
          setProfiles={setProfiles}
          apply={apply}
          savedSizes={savedSizes}
          saveSizes={saveSizes}
          change={(patch) => setPrintSettings({ ...printSettings, ...patch })}
          askReset={askReset}
        >
          {layout.error === null && zoom ? (
            <SheetLocator
              layout={layout}
              sheet={sheet}
              index={index}
              active={active}
              show={() => setZoom(false)}
            />
          ) : (
            labels[active - first] && (
              <button
                className="plain liveDesign"
                title={t("In Einzelansicht öffnen", "View single label")}
                aria-label={t("In Einzelansicht öffnen", "View single label")}
                onClick={() => setZoom(true)}
              >
                <LabelProof
                  size={currentSize}
                  design={draft.design}
                  drawing={labels[active - first]}
                />
                <ZoomIn20Regular />
              </button>
            )
          )}
        </PrintOptions>
      </div>
      {adding && (
        <SpecimenPicker
          ids={ids}
          collection={collection}
          close={() => add(false)}
          added={(next, id) => {
            changeJob(next);
            focus(Math.max(0, next.ids.indexOf(id)));
            add(false);
            report("");
          }}
        />
      )}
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
            apply({
              mode: "cut",
              marks: true,
              ruler: false,
              sheet: {
                ...orderSheet,
                width:
                  sheet.width > 0 && sheet.width <= 5080
                    ? sheet.width
                    : orderSheet.width,
                height:
                  sheet.height > 0 && sheet.height <= 5080
                    ? sheet.height
                    : orderSheet.height,
              },
            });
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
