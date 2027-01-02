import {
  textItem,
  type Box,
  type Design,
  type Field,
  type Font,
  type Item,
} from "./design.ts";
import type { Size } from "./order.ts";
import { builtin, importDesign, type Saved } from "./templates.ts";

export type Layout = {
  design: {
    name: string;
    preset: Design["preset"];
    box_size_mm: Size;
    frame?: Design["frame"];
    ink?: string;
    paper?: string;
    caption?: string;
    specimen_id?: number;
  };
  items: {
    field: Field;
    box?: Box;
    text?: string;
    font?: Font;
    size?: number;
    bold?: boolean;
    color?: string;
    align?: Item["align"];
    with_companions?: boolean;
  }[];
};

export function proposedDesign(
  { design, items }: Layout,
  list: Saved[],
): Saved {
  const draft = builtin(design.preset, design.caption);
  const defaults = new Map(
    draft.design.items.map((item) => [item.field, item]),
  );
  // Nur sichtbare Felder übernehmen. Der Import ergänzt die übrigen ausgeblendet.
  const visible = items.map((item): Item => {
    // Stufenfotos sind ausschließlich im lokalen Designer verfügbar.
    if (item.field === "photo") throw new Error("Unsupported proposal field");
    const base = defaults.get(item.field) ?? textItem();
    return {
      field: item.field,
      visible: true,
      text: item.field === "text" ? (item.text ?? "") : base.text,
      font: item.font ?? base.font,
      size: item.size ?? base.size,
      bold: item.bold ?? base.bold,
      align: item.align ?? base.align,
      color: item.color ?? design.ink ?? base.color,
      box: item.box,
      withCompanions: item.with_companions ?? base.withCompanions,
    };
  });
  const template = {
    ...draft,
    name: design.name,
    sheet: { ...draft.sheet, ...design.box_size_mm },
    design: {
      preset: design.preset,
      frame: design.frame ?? draft.design.frame,
      ink: design.ink ?? draft.design.ink,
      paper: design.paper ?? draft.design.paper,
      items: visible,
    },
  };
  return importDesign({ version: 1, template }, list);
}
