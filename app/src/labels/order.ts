import type { Packing } from "./packing";
import { boxSizes, defaultSheet, type Sheet } from "./sheet.ts";

export const orderSheet: Sheet = {
  ...defaultSheet,
  width: boxSizes[1][0],
  height: boxSizes[1][1],
  gapX: 3,
  gapY: 3,
};

export type Size = Pick<Sheet, "width" | "height">;

// Nur für die laufende Auswahl. IDs und Zuordnungen bleiben im Arbeitsspeicher.
export type Order = {
  sheet: Sheet;
  marks: boolean;
  mode: Packing;
  design: string;
  activeId: number;
  byId: ReadonlyMap<number, Size>;
};

export function restoreSizes(ids: number[], order?: Order) {
  const sizes = new Map<number, Size>();
  if (order?.byId.size)
    ids.forEach((id, index) => {
      const size = order.byId.get(id);
      if (size) sizes.set(index, size);
    });
  return sizes;
}
