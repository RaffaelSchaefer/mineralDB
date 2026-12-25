import { memo } from "react";
import type { Alignment, Guides } from "./alignment";

type Size = { width: number; height: number };

// Hilfen gehören nur auf die Arbeitsfläche. Jede fünfte Rasterlinie ist
// etwas kräftiger, die Strichstärken bleiben beim Zoomen gleich.
export const DraftGuides = memo(function DraftGuides({
  width,
  height,
  grid,
  axes,
}: Size & Pick<Guides, "grid" | "axes">) {
  if (!axes && !grid) return null;
  const paths = ["", ""];
  if (grid > 0) {
    // Bei großen Sonderformaten zu dichte Nebenlinien auslassen.
    let step = grid;
    while (Math.max(width, height) / step > 200) step *= 5;
    for (let i = 1; i * step < width; i++)
      paths[Number(i % 5 === 0)] += `M${i * step} 0V${height}`;
    for (let i = 1; i * step < height; i++)
      paths[Number(i % 5 === 0)] += `M0 ${i * step}H${width}`;
  }
  return (
    <g pointerEvents="none" aria-hidden="true" fill="none" stroke="#146a98">
      {paths.map(
        (d, i) =>
          d && (
            <path
              key={i}
              d={d}
              strokeOpacity={i ? 0.26 : 0.13}
              vectorEffect="non-scaling-stroke"
            />
          ),
      )}
      {axes && (
        <path
          d={`M${width / 2} 0V${height}M0 ${height / 2}H${width}`}
          stroke="#0f6cbd"
          strokeOpacity={0.75}
          strokeDasharray="6 4"
          vectorEffect="non-scaling-stroke"
        />
      )}
    </g>
  );
});

export function FieldGuides({
  width,
  height,
  vertical,
  horizontal,
}: Size & Pick<Alignment, "vertical" | "horizontal">) {
  let d = "";
  if (vertical !== undefined) d += `M${(vertical * width) / 100} 0V${height}`;
  if (horizontal !== undefined)
    d += `M0 ${(horizontal * height) / 100}H${width}`;
  return d ? (
    <path
      pointerEvents="none"
      aria-hidden="true"
      fill="none"
      stroke="#c12676"
      strokeWidth="1.25"
      vectorEffect="non-scaling-stroke"
      d={d}
    />
  ) : null;
}
