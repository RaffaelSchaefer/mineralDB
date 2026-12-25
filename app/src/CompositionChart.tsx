import { scaleLinear } from "d3-scale";
import { useId, useState } from "react";
import type { composition } from "./composition";
import "./composition.css";

const measures = [
  ["massPercent", "Massenanteil"],
  ["atomPercent", "Atomanteil"],
] as const;
type Measure = (typeof measures)[number][0];

const width = scaleLinear([0, 100], ["0%", "100%"]).clamp(true);
const ticks = width.ticks(4).slice(1, -1);
const percent = new Intl.NumberFormat("de-DE", {
  style: "percent",
  maximumFractionDigits: 2,
});
const trace = new Intl.NumberFormat("de-DE", {
  style: "percent",
  maximumSignificantDigits: 2,
});
const number = new Intl.NumberFormat("de-DE");

function share(value: number) {
  if (value >= 99.995 && value < 100) return ">\u00a099,99\u00a0%";
  return (value < 0.1 ? trace : percent).format(value / 100);
}

export default function CompositionChart({
  data,
}: {
  data: NonNullable<ReturnType<typeof composition>>;
}) {
  const group = useId();
  const [measure, setMeasure] = useState<Measure>("massPercent");

  return (
    <div className="compositionChart">
      <div
        className="compositionMeasure"
        role="radiogroup"
        aria-label="Anteil je Element"
      >
        {measures.map(([key, label]) => (
          <label key={key}>
            <input
              type="radio"
              name={group}
              value={key}
              checked={measure === key}
              onChange={() => setMeasure(key)}
            />
            <span>{label}</span>
          </label>
        ))}
      </div>
      <ul
        aria-label={measure === "massPercent" ? "Massenanteile" : "Atomanteile"}
      >
        {data.elements.map((element) => {
          const value = element[measure];
          return (
            <li key={element.symbol}>
              <span className="compositionSymbol">{element.symbol}</span>
              <span className="compositionName">
                {element.name}
                <span>
                  {number.format(element.count)}{" "}
                  {element.count === 1 ? "Atom" : "Atome"}
                </span>
              </span>
              <strong>{share(value)}</strong>
              <span className="compositionBar" aria-hidden="true">
                <span style={{ width: width(value) }} />
                {ticks.map((tick) => (
                  <i key={tick} style={{ left: width(tick) }} />
                ))}
              </span>
            </li>
          );
        })}
      </ul>
      <p>Aus der Idealformel berechnet. Deine Stufe kann davon abweichen.</p>
    </div>
  );
}
