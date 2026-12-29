import { useEffect, useRef, useState } from "react";
import { Button, Spinner } from "@fluentui/react-components";
import {
  DocumentCheckmark20Regular,
  DocumentPdf20Regular,
  Print20Regular,
  ChevronRight20Regular,
  CheckmarkCircle20Regular,
  ErrorCircle20Regular,
  Warning20Regular,
} from "@fluentui/react-icons";
import { number } from "../api";
import { t } from "../i18n";
import type { MineralEdits } from "../mineralEdits";
import type { Template } from "./design";
import type { LabelFields } from "./customText";
import type { Metrics } from "./fonts";
import type { SheetLayout } from "./sheet";
import type { Prepared } from "./preflight";
import { renderPdf, sendPdf, prepare } from "./output";
import { Modal, Pager } from "./UI";

type Action = "save" | "open" | "check";
type Review = { action: Action; prepared: Prepared };
type Props = {
  layout: SheetLayout | { error: string };
  ids: number[];
  metrics: Metrics;
  template: Template;
  fields?: LabelFields;
  mineralEdits?: MineralEdits;
  disabled: boolean;
  jump: (index: number) => void;
  report: (message: string, error?: boolean) => void;
};

function ReviewDialog({
  review,
  count,
  pages,
  copies,
  jump,
  close,
  proceed,
}: {
  review: Review;
  count: number;
  pages: number;
  copies: number;
  jump: (index: number) => void;
  close: () => void;
  proceed: () => void;
}) {
  const {
    action,
    prepared: { issues },
  } = review;
  const [page, go] = useState(0);
  const perPage = 30;
  const blocked = issues.filter((issue) => issue.blocked).length;
  const total = count * copies;
  const title = t("Druckprüfung", "Print check");
  return (
    <Modal className="confirm labelReview" label={title} close={close}>
      <h2 className="reviewHeading">{title}</h2>
      <p>
        {number(total)}{" "}
        {total === 1 ? t("Etikett", "label") : t("Etiketten", "labels")} ·{" "}
        {number(pages)}{" "}
        {pages === 1 ? t("Blatt", "sheet") : t("Blätter", "sheets")}
      </p>
      {blocked > 0 && (
        <strong role="alert" className="reviewBlock">
          {t(
            "Leere Etiketten müssen vor der Ausgabe korrigiert werden.",
            "Fix empty labels before continuing.",
          )}
        </strong>
      )}
      {issues.length ? (
        <>
          <div>
            {count === 1
              ? t("Eine Stufe prüfen", "One specimen to review")
              : t(
                  `${number(issues.length)} von ${number(count)} Stufen prüfen`,
                  `${number(issues.length)} of ${number(count)} specimens to review`,
                )}
          </div>
          <ul key={page} className="scroll">
            {issues.slice(page * perPage, (page + 1) * perPage).map((issue) => (
              <li key={issue.index}>
                <button
                  className="plain"
                  data-blocked={issue.blocked || undefined}
                  onClick={() => {
                    close();
                    jump(issue.index);
                  }}
                >
                  {issue.blocked ? (
                    <ErrorCircle20Regular />
                  ) : (
                    <Warning20Regular />
                  )}
                  <span>
                    <span className="reviewTitle">
                      <strong title={issue.name}>{issue.name}</strong>
                      <small>
                        {t("Blatt", "Sheet")} {number(issue.page + 1)} ·{" "}
                        {t("Stufe", "Specimen")} {number(issue.index + 1)}
                      </small>
                    </span>
                    {issue.reasons.map((reason) => (
                      <span key={reason}>{reason}</span>
                    ))}
                  </span>
                  <ChevronRight20Regular />
                </button>
              </li>
            ))}
          </ul>
          {issues.length > perPage && (
            <Pager
              page={page}
              count={Math.ceil(issues.length / perPage)}
              label={t("Seite", "Page")}
              go={go}
            />
          )}
        </>
      ) : (
        <p className="reviewSuccess">
          <CheckmarkCircle20Regular />
          {t(
            "Alle Etiketten wurden geprüft. Keine Hinweise.",
            "All labels checked. No issues found.",
          )}
        </p>
      )}
      {action === "open" && pages > 5 && (
        <p>
          {t(
            "Prüfe im Druckdialog die gewünschte Seitenzahl.",
            "Check the page count in the print dialog.",
          )}
        </p>
      )}
      <div className="tools">
        <Button onClick={close}>
          {action === "check" || blocked
            ? t("Schließen", "Close")
            : t("Abbrechen", "Cancel")}
        </Button>
        {!blocked && action !== "check" && (
          <Button appearance="primary" onClick={proceed}>
            {action === "open"
              ? t("Zum Druckdialog", "Open print dialog")
              : t("PDF speichern", "Save PDF")}
          </Button>
        )}
      </div>
    </Modal>
  );
}

export function PrintActions({
  layout,
  ids,
  metrics,
  template,
  fields,
  mineralEdits,
  disabled,
  jump,
  report,
}: Props) {
  const [review, show] = useState<Review>();
  const [progress, setProgress] = useState("");
  const [systemDialog, setSystemDialog] = useState(false);
  const abort = useRef<AbortController | null>(null);
  useEffect(() => () => abort.current?.abort(), []);
  async function run(action: Action, checked?: Prepared) {
    if (layout.error !== null || disabled || abort.current) return;
    const controller = new AbortController();
    abort.current = controller;
    show(undefined);
    report("");
    setProgress(t("Etiketten werden geprüft …", "Checking labels …"));
    try {
      const prepared =
        checked ??
        (await prepare(
          ids,
          template,
          layout,
          metrics,
          controller.signal,
          setProgress,
          fields,
          mineralEdits,
        ));
      controller.signal.throwIfAborted();
      if (
        action === "check" ||
        (!checked &&
          (prepared.issues.length || (action === "open" && layout.pages > 5)))
      ) {
        show({ action, prepared });
        return;
      }
      setProgress(t("PDF wird erstellt …", "Creating PDF …"));
      const bytes = await renderPdf(
        prepared,
        template,
        layout,
        metrics,
        controller.signal,
        setProgress,
      );
      controller.signal.throwIfAborted();
      setSystemDialog(true);
      setProgress(
        action === "save"
          ? t("Speicherort auswählen …", "Choose where to save …")
          : t("Druckdialog wird geöffnet …", "Opening the print dialog …"),
      );
      const result = await sendPdf(action, bytes);
      if (result !== "cancelled")
        report(
          result === "saved"
            ? t("PDF gespeichert.", "PDF saved.")
            : result === "printed"
              ? t("Druckauftrag übergeben.", "Print job submitted.")
              : t(
                  "PDF geöffnet. Wähle im Druckdialog „Tatsächliche Größe“ oder 100 %.",
                  "PDF opened. Choose “Actual size” or 100% in the print dialog.",
                ),
        );
    } catch (reason) {
      if (!controller.signal.aborted)
        report(reason instanceof Error ? reason.message : String(reason), true);
    } finally {
      abort.current = null;
      setSystemDialog(false);
      setProgress("");
    }
  }
  const check = t("Alle Etiketten prüfen", "Check all labels");
  return (
    <>
      <Button
        appearance="subtle"
        disabled={disabled}
        title={check}
        aria-label={check}
        icon={<DocumentCheckmark20Regular />}
        onClick={() => run("check")}
      >
        <span className="labelCheckText">{t("Prüfen", "Check")}</span>
      </Button>
      <Button
        disabled={disabled}
        icon={<DocumentPdf20Regular />}
        aria-label={t("PDF speichern", "Save PDF")}
        title={t("PDF speichern", "Save PDF")}
        onClick={() => run("save")}
      >
        <span className="outputText">{t("PDF speichern", "Save PDF")}</span>
      </Button>
      <Button
        disabled={disabled}
        appearance="primary"
        icon={<Print20Regular />}
        aria-label={t("Drucken …", "Print …")}
        title={t("Drucken …", "Print …")}
        onClick={() => run("open")}
      >
        <span className="outputText">{t("Drucken …", "Print …")}</span>
      </Button>
      {review && layout.error === null && (
        <ReviewDialog
          review={review}
          pages={layout.pages}
          count={ids.length}
          copies={template.sheet.copies}
          jump={jump}
          close={() => show(undefined)}
          proceed={() => run(review.action, review.prepared)}
        />
      )}
      {progress && (
        <Modal
          label={t("Druckvorbereitung", "Preparing to print")}
          close={() => {
            if (!systemDialog) abort.current?.abort();
          }}
        >
          <Spinner label={progress} />
          {!systemDialog && (
            <div className="tools">
              <Button onClick={() => abort.current?.abort()}>
                {t("Abbrechen", "Cancel")}
              </Button>
            </div>
          )}
        </Modal>
      )}
    </>
  );
}
