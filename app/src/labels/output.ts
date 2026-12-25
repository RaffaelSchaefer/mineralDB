import { invoke } from "@tauri-apps/api/core";
import { request, type Row } from "../api";
import { mineralLookup } from "../minerals";
import data from "../minerals.json";
import {
  arrange,
  drawLabel,
  type Box,
  type Template,
  type Specimen,
} from "./design";
import type { Metrics } from "./fonts";
import type { SheetLayout, Slot } from "./sheet";

const lookup = mineralLookup(data.entries);

export function specimen(row: Row): Specimen {
  const { code, mineral, place, country, form, companions, year } = row;
  return {
    code,
    mineral,
    place,
    country,
    form,
    companions,
    year,
    formula:
      lookup(mineral)?.formula?.replace(/\s*\*\s*(?=[^*]*H₂O)/gu, "·") ?? "",
  };
}

// Das Motiv wird vor dem Drehen im ursprünglichen Dosenformat gesetzt.
export function labelLayouts(template: Template) {
  const cache = new Map<string, { template: Template; boxes: Box[] }>();
  return (slot: Pick<Slot, "width" | "height">) => {
    const width = slot.width ?? template.sheet.width;
    const height = slot.height ?? template.sheet.height;
    const key = `${width}x${height}`;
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

export async function output(
  action: "save" | "open",
  ids: number[],
  template: Template,
  layout: SheetLayout,
  metrics: Metrics,
  signal: AbortSignal,
  status: (text: string) => void,
) {
  const { makePdf } = await import("./pdf");
  const rows: Specimen[] = [];
  // Die Sammlung kann mehrere Zehntausend Treffer enthalten. Nur die tatsächlich
  // druckbaren Felder behalten und die Reihenfolge der Abfrage prüfen.
  for (let i = 0; i < ids.length; i += 1000) {
    signal.throwIfAborted();
    const chunk = ids.slice(i, i + 1000);
    const entries = await request<Row[]>("rows", { ids: chunk });
    if (
      entries.length !== chunk.length ||
      entries.some((row, j) => row.id !== chunk[j])
    )
      throw new Error(
        "Die Sammlung hat sich geändert. Öffne den Editor erneut.",
      );
    rows.push(...entries.map(specimen));
    status(`${rows.length} von ${ids.length} Stufen geladen`);
  }
  const layoutFor = labelLayouts(template);
  const needsQr = template.design.items.some(
    (i) => i.visible && i.field === "qr",
  );
  function draw(index: number, slot: Slot) {
    signal.throwIfAborted();
    const row = rows[index];
    const name = row.code || row.mineral || String(index + 1);
    if (needsQr && new TextEncoder().encode(row.code).length > 512)
      throw new Error(
        `Die Nummer von Stufe ${index + 1} ist zu lang für einen QR-Code.`,
      );
    const { template: sized, boxes } = layoutFor(slot);
    const { marks, empty } = drawLabel(sized, boxes, row, metrics.measure);
    if (empty)
      throw new Error(
        `Das Etikett für „${name}“ ist leer. Blende ein weiteres Feld ein.`,
      );
    for (const mark of marks) {
      if (mark.kind !== "text") continue;
      const missing = metrics.missing(mark.face, mark.text);
      if (missing)
        throw new Error(
          `Die Schrift enthält das Zeichen „${missing}“ bei „${name}“ nicht. Wähle eine andere Schrift.`,
        );
    }
    return marks;
  }
  const bytes = await makePdf(template, layout, draw, metrics.bytes, (page) =>
    status(`PDF wird erstellt · Blatt ${page} von ${layout.pages}`),
  );
  signal.throwIfAborted();
  status(
    action === "save"
      ? "Speicherort auswählen …"
      : "Druckdatei wird geöffnet …",
  );
  return invoke<"saved" | "opened" | "printed" | "cancelled">(
    "label_pdf",
    bytes,
    {
      headers: { "x-label-action": action },
    },
  );
}
