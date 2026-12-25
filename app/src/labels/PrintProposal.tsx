import { useEffect, useMemo, useState } from "react";
import { Spinner } from "@fluentui/react-components";
import { TableSimple20Regular, ZoomIn20Regular } from "@fluentui/react-icons";
import { number, useQuery, type LabelRow } from "../api";
import { t } from "../i18n";
import { LabelProof, PrintPreview } from "./Artwork";
import { mm } from "./Controls";
import { drawLabel } from "./design";
import { loadFonts, type Metrics } from "./fonts";
import { queued, restoreSizes, type QueueEntry } from "./order";
import { locate, planSheet } from "./packing";
import { labelLayouts } from "./preflight";
import { PrintActions } from "./PrintActions";
import { proposedDesign, type Layout } from "./proposedDesign";
import type { Sheet } from "./sheet";
import { specimen } from "./specimen";
import { Pager, pagesText, TinyText } from "./UI";
import "./labels.css";
import "./studio.css";
import "./print-proposal.css";

export type PrintJob = {
  layout: Layout;
  rows: QueueEntry[];
  sheet: Sheet;
  mode: "cut" | "paper";
  marks: boolean;
};

function preview(job: PrintJob) {
  const entries = queued(job.rows);
  const sizes = restoreSizes(entries.ids, entries);
  const layout = planSheet(job.sheet, entries.ids.length, job.mode, sizes);
  let template;
  try {
    const { design } = proposedDesign(job.layout, []);
    template = { design, sheet: job.sheet, marks: job.marks };
  } catch {
    // Auch bei einem beschädigten Entwurf bleibt Verwerfen möglich.
  }
  return { ids: entries.ids, sizes, layout, template };
}

// Druckvorschläge sind eigenständige Aufträge. Weder die Etikettenliste noch
// die Druckeinstellungen auf diesem Gerät werden beim Öffnen verändert.
export default function PrintProposal({ job }: { job: PrintJob }) {
  const [metrics, setMetrics] = useState<Metrics | null>();
  const [page, setPage] = useState(0);
  const [active, focus] = useState(0);
  const [single, zoom] = useState(false);
  const [notice, setNotice] = useState<{ text: string; error?: boolean }>();
  useEffect(() => {
    void loadFonts().then(setMetrics, () => setMetrics(null));
  }, []);
  const { sheet, rows } = job;
  const { ids, sizes, layout, template } = useMemo(() => preview(job), [job]);
  const { data, error } = useQuery<LabelRow[]>("labelRows", { ids });
  const changed =
    data &&
    (data.length !== rows.length ||
      data.some(
        ({ id, code, mineral }, i) =>
          id !== rows[i].id ||
          code !== rows[i].code ||
          mineral !== rows[i].mineral,
      ));
  const labels = useMemo(() => {
    if (!template || !metrics || !data || changed) return [];
    const layoutFor = labelLayouts(template);
    return data.map((row, i) => {
      const { template: sized, boxes } = layoutFor(sizes.get(i) ?? sheet);
      return drawLabel(sized, boxes, specimen(row), metrics.measure);
    });
  }, [template, metrics, data, changed, sizes, sheet]);
  if (!template || !rows.length)
    return (
      <p role="alert">{t("Ungültiger Druckauftrag.", "Invalid print job.")}</p>
    );
  if (layout.error !== null || error)
    return <p role="alert">{layout.error || error}</p>;
  if (changed)
    return (
      <p role="alert">
        {t(
          "Mindestens eine Stufe fehlt oder hat eine andere Nummer oder einen anderen Mineralnamen. Bitte deinen Assistenten um einen neuen Druckauftrag.",
          "A specimen is missing or its number or mineral has changed. Ask your assistant for a new print job.",
        )}
      </p>
    );
  if (metrics === null)
    return (
      <p role="alert">
        {t(
          "Die Schriften konnten nicht geladen werden.",
          "The fonts could not be loaded.",
        )}
      </p>
    );
  if (!metrics || !data)
    return (
      <Spinner label={t("Vorschau wird geladen …", "Loading preview …")} />
    );

  const total = ids.length * sheet.copies;
  const size = sizes.get(active) ?? sheet;
  const inspect = (i: number) => {
    focus(i);
    zoom(true);
  };
  const index = locate(layout, active, page);
  return (
    <>
      <div className="reviewName">
        <h2>
          {job.layout.design.name}
          <span>
            {t("Druckauftrag", "Print job")} · {sheet.format}
          </span>
        </h2>
        <p>
          {number(total)}{" "}
          {total === 1 ? t("Etikett", "label") : t("Etiketten", "labels")}
          {" · "}
          {pagesText(layout.pages)}
          {" · "}
          {number(sheet.copies)}{" "}
          {sheet.copies === 1
            ? t("Kopie pro Stufe", "copy per specimen")
            : t("Kopien pro Stufe", "copies per specimen")}
        </p>
      </div>
      <div className="tools">
        <PrintActions
          layout={layout}
          ids={ids}
          template={template}
          metrics={metrics}
          disabled={false}
          jump={inspect}
          report={(text, failed) => setNotice({ text, error: failed })}
        />
      </div>
      {notice?.text && (
        <p role={notice.error ? "alert" : "status"} className="labelNote">
          {notice.text}
        </p>
      )}
      <div className="proposedPrint">
        <div className="previewNavigation">
          <div className="studioSwitch">
            <button
              type="button"
              className="plain"
              aria-pressed={!single}
              onClick={() => zoom(false)}
            >
              <TableSimple20Regular />
              {t("Bogen", "Sheet")}
            </button>
            <button
              type="button"
              className="plain"
              aria-pressed={single}
              onClick={() => zoom(true)}
            >
              <ZoomIn20Regular />
              {t("Etikett", "Label")}
            </button>
          </div>
          <Pager
            page={single ? active : index}
            count={single ? ids.length : layout.pages}
            label={single ? t("Stufe", "Specimen") : t("Blatt", "Sheet")}
            go={(n) => {
              if (single) focus(n);
              else {
                setPage(n);
                focus(layout.page(n)[0].index);
              }
            }}
          />
        </div>
        {single ? (
          <div className="labelStage">
            <LabelProof
              size={size}
              design={template.design}
              drawing={labels[active]}
              label={t("Einzelansicht", "Single label")}
            />
          </div>
        ) : (
          <PrintPreview
            template={template}
            layout={layout}
            index={index}
            first={0}
            labels={labels}
            active={active}
            focus={focus}
            inspect={inspect}
            start={() => {}}
          />
        )}
        <div className="labelSummary" aria-live="polite">
          <strong>
            {rows[active].mineral} {rows[active].code}
          </strong>
          <span>
            {mm(size.width)} × {mm(size.height)} mm
          </span>
          <TinyText labels={[labels[active]]} />
        </div>
      </div>
    </>
  );
}
