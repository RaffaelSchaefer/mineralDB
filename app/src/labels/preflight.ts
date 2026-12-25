import { t, locale } from "../i18n.ts";
import {
  arrange,
  drawLabel,
  qrIssue,
  pt,
  type Box,
  type Mark,
  type Template,
  type Specimen,
} from "./design.ts";
import type { Metrics } from "./fonts";
import type { Slot } from "./sheet";

// Das Motiv wird vor dem Drehen im ursprünglichen Dosenformat gesetzt.
export function labelLayouts(template: Template) {
  const cache = new Map<string, { template: Template; boxes: Box[] }>();
  return (slot: Pick<Slot, "width" | "height">) => {
    const width = slot.width ?? template.sheet.width;
    const height = slot.height ?? template.sheet.height;
    const key = width + "x" + height;
    let result = cache.get(key);
    if (!result) {
      const sheet = { ...template.sheet, width, height };
      result = {
        template: { ...template, sheet },
        boxes: arrange(template.design, sheet),
      };
      cache.set(key, result);
    }
    return result;
  };
}

export type Issue = {
  index: number;
  page: number;
  name: string;
  blocked: boolean;
  reasons: string[];
};
export type Drawing = ReturnType<typeof drawLabel>;
export type Prepared = {
  issues: Issue[];
  draw: (index: number, slot: Slot) => Mark[];
};

export function smallMarks(labels: Drawing[]) {
  let text = Infinity,
    qr = Infinity;
  for (const label of labels)
    for (const mark of label.marks) {
      if (mark.kind === "text") text = Math.min(text, mark.size * pt);
      if (mark.kind === "path" && mark.qr) qr = Math.min(qr, mark.scale);
    }
  const reasons: string[] = [];
  if (text < 4)
    reasons.push(
      t("Kleine Schrift", "Small text") +
        " · " +
        text.toLocaleString(locale(), { maximumFractionDigits: 1 }) +
        " pt",
    );
  // Druckhinweis, kein hartes Limit. Maßgeblich ist ein einzelnes QR-Modul.
  if (qr < 0.3)
    reasons.push(
      t("Kleiner QR-Code", "Small QR code") +
        " · " +
        qr.toLocaleString(locale(), { maximumFractionDigits: 3 }) +
        t(" mm je Modul", " mm per module"),
    );
  return reasons;
}

export function inspectLabel(
  label: Drawing,
  row: Pick<Specimen, "code" | "mineral">,
  qr: boolean,
  metrics: Metrics,
  index: number,
  page: number,
): Issue | undefined {
  const reasons = smallMarks([label]);
  if (label.empty)
    reasons.unshift(
      t(
        "Leeres Etikett. Blende ein weiteres Feld ein.",
        "Empty label. Show another field.",
      ),
    );
  const problem = qr && qrIssue(row.code);
  if (problem) reasons.push(problem);
  const missing = new Set<string>();
  for (const mark of label.marks) {
    if (mark.kind !== "text") continue;
    for (const char of metrics.missing(mark.face, mark.text)) missing.add(char);
  }
  if (missing.size)
    reasons.push(
      t("Zeichen fehlen in der Schrift", "Missing font characters") +
        " · " +
        [...missing].join(" "),
    );
  if (!reasons.length) return;
  return {
    index,
    page,
    name:
      [row.code, row.mineral].filter(Boolean).join(" · ") || String(index + 1),
    blocked: label.empty,
    reasons,
  };
}

// Jede Stufe einmal im tatsächlichen Format prüfen. Die Druckdaten bleiben
// zwischen Prüfung und PDF identisch, ohne sämtliche QR-Pfade aufzubewahren.
export async function inspectJob(
  rows: Specimen[],
  template: Template,
  layout: { pages: number; page: (index: number) => Slot[] },
  metrics: Metrics,
  signal: AbortSignal,
  progress: (n: number) => void,
): Promise<Prepared> {
  const layoutFor = labelLayouts(template);
  const qr = template.design.items.some((i) => i.visible && i.field === "qr");
  function render(index: number, slot: Slot) {
    signal.throwIfAborted();
    const { template: sized, boxes } = layoutFor(slot);
    return drawLabel(sized, boxes, rows[index], metrics.measure);
  }
  const issues: Issue[] = [];
  const seen = new Set<number>();
  let last = performance.now();
  for (let page = 0; page < layout.pages; page++) {
    signal.throwIfAborted();
    for (const slot of layout.page(page)) {
      const { index } = slot;
      if (seen.has(index)) continue;
      seen.add(index);
      const issue = inspectLabel(
        render(index, slot),
        rows[index],
        qr,
        metrics,
        index,
        page,
      );
      if (issue) issues.push(issue);
      if (performance.now() - last > 32) {
        progress(seen.size);
        await new Promise((resolve) => setTimeout(resolve, 0));
        last = performance.now();
      }
    }
  }
  signal.throwIfAborted();
  return { issues, draw: (index, slot) => render(index, slot).marks };
}
