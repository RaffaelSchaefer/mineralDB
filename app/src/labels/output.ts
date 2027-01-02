import { language, localizeError, t } from "../i18n.ts";
import { invoke } from "@tauri-apps/api/core";
import { useEffect, useState } from "react";
import { number, request, useQuery } from "../api.ts";
import type { MineralEdits } from "../mineralEdits";
import { labelQuery, localSpecimen, type LocalLabelRow } from "./specimen.ts";
import { usedFields, type LabelFields } from "./customText.ts";
import { inspectJob, type Prepared } from "./preflight.ts";
import { usesPhoto, type Template, type Specimen } from "./design.ts";
import type { Metrics } from "./fonts";
import type { SheetLayout } from "./sheet";

// Große Originale nur paarweise dekodieren. Bilder bleiben beim jeweiligen
// Auftrag, unabhängig von Design, Bibliothek und allgemeinen Etikettendaten.
async function loadPhotos(
  entries: LocalLabelRow[],
  signal: AbortSignal,
  progress?: (n: number) => void,
) {
  const photos: Specimen["photo"][] = [];
  for (let i = 0; i < entries.length && !signal.aborted; i += 2) {
    await Promise.all(
      entries.slice(i, i + 2).map(async ({ id }, j) => {
        try {
          photos[i + j] =
            (await invoke<string | null>("label_photo", { id })) ?? undefined;
        } catch {
          photos[i + j] = null;
        }
      }),
    );
    if (!signal.aborted) progress?.(photos.length);
  }
  return photos;
}

export function useLabelRows(
  ids: number[] | null,
  fields: LabelFields,
  withPhotos: boolean,
) {
  const { action, params } = labelQuery(ids ?? [], fields);
  const { data, error } = useQuery<LocalLabelRow[]>(
    action,
    ids ? params : null,
  );
  const [loaded, setLoaded] = useState<{
    rows: LocalLabelRow[];
    photos: Specimen["photo"][];
  }>();
  // Beim Blättern nie die Bilder der zuletzt angezeigten Stufen einsetzen.
  const photos =
    withPhotos && loaded?.rows === data ? loaded?.photos : undefined;
  if (loaded && !photos) setLoaded(undefined);
  useEffect(() => {
    if (!data || !withPhotos) return;
    const controller = new AbortController();
    void loadPhotos(data, controller.signal).then((images) => {
      if (!controller.signal.aborted) setLoaded({ rows: data, photos: images });
    });
    return () => controller.abort();
  }, [data, withPhotos]);
  return { data: withPhotos && !photos ? undefined : data, error, photos };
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
  // KI-Druckvorschläge haben keinen lokalen Feldkatalog.
  const withPhotos = fields !== undefined && usesPhoto(template.design);
  const loaded = (n: number) =>
    status(
      t(
        `${number(n)} von ${number(ids.length)} ${ids.length === 1 ? "Stufe" : "Stufen"} geladen`,
        `Loaded ${number(n)} of ${number(ids.length)} ${ids.length === 1 ? "specimen" : "specimens"}`,
      ),
    );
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
    const photos = withPhotos
      ? await loadPhotos(entries, signal, (n) => loaded(i + n))
      : undefined;
    signal.throwIfAborted();
    rows.push(
      ...entries.map((row, j) =>
        localSpecimen(row, selected, mineralEdits, photos?.[j]),
      ),
    );
    if (!withPhotos) loaded(rows.length);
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
