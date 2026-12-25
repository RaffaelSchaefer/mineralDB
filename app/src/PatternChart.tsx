import { scaleLinear } from "d3-scale";
import { useId, useRef, useState, useLayoutEffect } from "react";
import { Button } from "@fluentui/react-components";
import {
  ChevronLeft16Regular,
  ChevronRight16Regular,
} from "@fluentui/react-icons";
import type { Pattern } from "./mineralPatterns";

const format = new Intl.NumberFormat("de-DE", { maximumFractionDigits: 4 });
type Props = { pattern: Pattern; kind: "reflectance" | "diffraction" };

export default function PatternChart({ pattern, kind }: Props) {
  const gradient = useId();
  const spectrum = kind === "reflectance";
  const values: [number, number][] = spectrum
    ? (pattern.reflection ?? []).map((r, i) => [400 + i * 20, r])
    : [...pattern.lines].sort(([a], [b]) => a - b);
  const [index, select] = useState(
    spectrum ? 8 : values.findIndex(([, v]) => v === 100),
  );
  const [width, resize] = useState(380);
  const root = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const observer = new ResizeObserver(([entry]) =>
      resize(Math.max(200, entry.contentRect.width)),
    );
    observer.observe(root.current!);
    return () => observer.disconnect();
  }, []);
  const x = scaleLinear(
    [values[0][0], values[values.length - 1][0]],
    [38, width - 21],
  );
  if (!spectrum) x.nice(5);
  const y = scaleLinear([0, 100], [140, 12]);
  const unit = spectrum ? "nm" : "Å";
  const [position, value] = values[index];
  const legend =
    format.format(position) +
    " " +
    unit +
    " · " +
    format.format(value) +
    (spectrum ? " %" : " / 100");
  const label = spectrum
    ? "Reflexion in Prozent nach Wellenlänge"
    : "Relative Intensität nach Netzebenenabstand";
  function nearest(pixel: number) {
    const target = x.invert(pixel);
    select(
      values.reduce(
        (best, [d], i) =>
          Math.abs(d - target) < Math.abs(values[best][0] - target) ? i : best,
        0,
      ),
    );
  }
  return (
    <div className="patternChart" ref={root}>
      <div className="patternLegend">
        <span>{spectrum ? "Reflexion" : "Intensität"}</span>
        <Button
          size="small"
          appearance="subtle"
          disabled={index === 0}
          icon={<ChevronLeft16Regular />}
          aria-label="Vorheriger Messwert"
          onClick={() => select(index - 1)}
        />
        <output>{legend}</output>
        <Button
          size="small"
          appearance="subtle"
          disabled={index === values.length - 1}
          icon={<ChevronRight16Regular />}
          aria-label="Nächster Messwert"
          onClick={() => select(index + 1)}
        />
      </div>
      <svg
        role="img"
        aria-label={label}
        width="100%"
        height="178"
        viewBox={"0 0 " + width + " 178"}
        onPointerMove={(event) => {
          if (event.pointerType === "mouse" || event.buttons)
            nearest(
              event.clientX - event.currentTarget.getBoundingClientRect().left,
            );
        }}
        onPointerDown={(event) =>
          nearest(
            event.clientX - event.currentTarget.getBoundingClientRect().left,
          )
        }
      >
        {y.ticks(4).map((n) => (
          <g key={n}>
            <line
              x1={x.range()[0]}
              x2={x.range()[1]}
              y1={y(n)}
              y2={y(n)}
              stroke="var(--line)"
            />
            <text x="29" y={y(n) + 4} textAnchor="end">
              {n}
            </text>
          </g>
        ))}
        {spectrum && (
          <>
            <defs>
              <linearGradient id={gradient}>
                {[
                  "#764aba",
                  "#3c54da",
                  "#13a1cf",
                  "#27af71",
                  "#dcce17",
                  "#f48c0f",
                  "#c52b34",
                ].map((c, i) => (
                  <stop key={c} offset={i / 6} stopColor={c} />
                ))}
              </linearGradient>
            </defs>
            <rect
              x={x(400)}
              y="144"
              height="5"
              width={x(700) - x(400)}
              fill={"url(#" + gradient + ")"}
            />
            <polyline
              fill="none"
              stroke="var(--accent)"
              strokeWidth={2}
              points={values.map(([nm, r]) => x(nm) + "," + y(r)).join(" ")}
            />
            <line
              x1={x(position)}
              x2={x(position)}
              y1={y(value)}
              y2={y(0)}
              stroke="var(--accent)"
              strokeDasharray="4 3"
            />
          </>
        )}
        {values.map(([d, v], i) => (
          <g key={d}>
            {!spectrum && (
              <line
                x1={x(d)}
                x2={x(d)}
                y1={y(0)}
                y2={y(v)}
                stroke="var(--accent)"
                strokeWidth={i === index ? 4 : 2.5}
              />
            )}
            <circle
              cx={x(d)}
              cy={y(v)}
              r={i === index ? 5 : 3}
              fill={i === index ? "var(--accent)" : "var(--base)"}
              stroke="var(--accent)"
              strokeWidth={1.5}
            />
          </g>
        ))}
        {x.ticks(width < 370 ? 3 : 6).map((n) => (
          <text key={n} x={x(n)} y={166} textAnchor="middle">
            {format.format(n)}
          </text>
        ))}
      </svg>
      <div className="patternCaption">
        {spectrum ? "Wellenlänge (nm)" : "Netzebenenabstand d (Å)"}
      </div>
      <p>
        {spectrum
          ? "Reflexion von 400 bis 700 nm in Schritten von 20 nm."
          : "Sieben Linien der synthetischen Referenzprobe. Die stärkste Linie hat den Wert 100."}{" "}
        Handbook of Mineralogy.
      </p>
    </div>
  );
}
