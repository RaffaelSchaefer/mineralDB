import { language, localizeError, t } from "../i18n.ts";
import { invoke } from "@tauri-apps/api/core";
import { number, request, useQuery } from "../api.ts";
import type { MineralEdits } from "../mineralEdits";
import { labelQuery, localSpecimen, type LocalLabelRow } from "./specimen.ts";
import { usedFields, type LabelFields } from "./customText.ts";
import { inspectJob, type Prepared } from "./preflight.ts";
import type { Template, Specimen } from "./design";
import type { Metrics } from "./fonts";
import type { SheetLayout } from "./sheet";

export function useLabelRows(ids: number[] | null, fields: LabelFields) {
  const { action, params } = labelQuery(ids ?? [], fields);
  return useQuery<LocalLabelRow[]>(action, ids ? params : null);
}

export async function prepare(
  ids: number[],
  template: Template,
  layout: SheetLayout,
  metrics: Metrics,
  signal: AbortSignal,
  status: (text: string) => void,
  fields?: LabelFields,
  mineralEdits?: MineralEdits,
) {
  const rows: Specimen[] = [];
  const selected = fields && usedFields([template.design], fields);
  // Die Sammlung kann mehrere Zehntausend Treffer enthalten. Nur die tatsächlich
  // druckbaren Felder behalten und die Reihenfolge der Abfrage prüfen.
  for (let i = 0; i < ids.length; i += 1000) {
    signal.throwIfAborted();
    const chunk = ids.slice(i, i + 1000);
    const { action, params } = labelQuery(chunk, selected);
    const entries = await request<LocalLabelRow[]>(action, params);
    if (
      entries.length !== chunk.length ||
      entries.some((row, j) => row.id !== chunk[j])
    )
      throw new Error(
        t(
          "Die Sammlung hat sich geändert. Öffne den Editor erneut.",
          "The collection has changed. Reopen the editor.",
        ),
      );
    rows.push(
      ...entries.map((row) => localSpecimen(row, selected, mineralEdits)),
    );
    status(
      t(
        `${number(rows.length)} von ${number(ids.length)} ${ids.length === 1 ? "Stufe" : "Stufen"} geladen`,
        `Loaded ${number(rows.length)} of ${number(ids.length)} ${ids.length === 1 ? "specimen" : "specimens"}`,
      ),
    );
  }
  return inspectJob(rows, template, layout, metrics, signal, (n) =>
    status(
      t("Etiketten prüfen", "Checking labels") +
        " · " +
        number(n) +
        " / " +
        number(ids.length),
    ),
  );
}

export async function renderPdf(
  prepared: Prepared,
  template: Template,
  layout: SheetLayout,
  metrics: Metrics,
  signal: AbortSignal,
  status: (text: string) => void,
) {
  if (prepared.issues.some((issue) => issue.blocked))
    throw new Error(
      t(
        "Der Auftrag enthält leere Etiketten.",
        "The job contains empty labels.",
      ),
    );
  const { makePdf } = await import("./pdf.ts");
  const draw: Prepared["draw"] = (index, slot) => {
    signal.throwIfAborted();
    return prepared.draw(index, slot);
  };
  signal.throwIfAborted();
  return makePdf(template, layout, draw, metrics.bytes, (page) =>
    status(
      t(
        `PDF wird erstellt · Blatt ${number(page)} von ${number(layout.pages)}`,
        `Creating PDF · Sheet ${number(page)} of ${number(layout.pages)}`,
      ),
    ),
  );
}
export function sendPdf(action: "save" | "open", bytes: Uint8Array) {
  return invoke<"saved" | "opened" | "printed" | "cancelled">(
    "label_pdf",
    bytes,
    {
      headers: { "x-label-action": action, "x-language": language() },
    },
  ).catch((error: unknown) => {
    throw new Error(localizeError(String(error)));
  });
}
