// Entry point for the embedded label renderer. Inputs are passed as JSON data.
import { language, setLanguage, type Language } from "../i18n.ts";
import type { LabelRow } from "../api";
import { arrange, drawLabel, type Measure } from "./design.ts";
import { queued, restoreSizes, orderSheet, type QueueEntry } from "./order.ts";
import { planSheet, type Packing } from "./packing.ts";
import { proposedDesign, type Layout } from "./proposedDesign.ts";
import { sample } from "./sample.ts";
import { specimen } from "./specimen.ts";
import { builtin, type Saved } from "./templates.ts";

export function defaults(input: string) {
  const preset: Layout["design"]["preset"] = JSON.parse(input);
  return JSON.stringify(
    builtin(preset)
      .design.items.filter((i) => i.visible)
      .map(({ field }) => ({ field })),
  );
}

export function preview(input: string, measure: Measure) {
  const { layout, row }: { layout: Layout; row?: LabelRow } = JSON.parse(input);
  const draft = proposedDesign(layout, []);
  const { design, sheet } = draft;
  const entry = row ? specimen(row) : sample();
  const drawing = drawLabel(draft, arrange(design, sheet), entry, measure);
  return JSON.stringify({ ...drawing, paper: design.paper });
}

export function save(input: string) {
  const {
    layout,
    names,
    lang,
  }: {
    layout: Layout;
    names: Saved[];
    lang: Language;
  } = JSON.parse(input);
  setLanguage(lang);
  return JSON.stringify(proposedDesign(layout, names));
}

export function plan(input: string) {
  const {
    layout,
    rows,
    options,
  }: {
    layout: Layout;
    rows: QueueEntry[];
    options: {
      copies: number;
      format: "A3" | "A4" | "A5" | "A6";
      margin_mm: number;
      gap_mm: number;
      mode: Packing;
    };
  } = JSON.parse(input);
  const sheet = {
    ...orderSheet,
    ...layout.design.box_size_mm,
    format: options.format,
    copies: options.copies,
    top: options.margin_mm,
    bottom: options.margin_mm,
    left: options.margin_mm,
    right: options.margin_mm,
    gapX: options.gap_mm,
    gapY: options.gap_mm,
  };
  const job = queued(rows);
  const result = planSheet(
    sheet,
    rows.length,
    options.mode,
    restoreSizes(job.ids, job),
  );
  if (result.error !== null) {
    const current = language();
    setLanguage("en");
    const error = result.error;
    setLanguage(current);
    return JSON.stringify({ error });
  }
  return JSON.stringify({
    sheet,
    pages: result.pages,
    paper_mm: { width: result.width, height: result.height },
    first_page: result
      .page(0)
      .slice(0, 100)
      .map(({ index, ...slot }) => ({
        specimen_id: rows[index].id,
        ...slot,
      })),
  });
}
