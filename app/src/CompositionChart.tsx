import { t, locale } from "./i18n";
import { useId, useState } from "react";
import type { composition } from "./composition";
import "./composition.css";

const measures = [
  ["massPercent", "Massenanteil", "Mass fraction"],
  ["atomPercent", "Atomanteil", "Atomic fraction"],
] as const;
type Measure = (typeof measures)[number][0];

function share(value: number) {
  if (value >= 99.995 && value < 100)
    return t(">\u00a099,99\u00a0%", ">\u00a099.99%");
  return (value / 100).toLocaleString(locale(), {
    style: "percent",
    ...(value < 0.1
      ? { maximumSignificantDigits: 2 }
      : { maximumFractionDigits: 2 }),
  });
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
        aria-label={t("Anteil je Element", "Fraction by element")}
      >
        {measures.map(([key, de, en]) => (
          <label key={key}>
            <input
              type="radio"
              name={group}
              value={key}
              checked={measure === key}
              onChange={() => setMeasure(key)}
            />
            <span>{t(de, en)}</span>
          </label>
        ))}
      </div>
      <ul
        aria-label={
          measure === "massPercent"
            ? t("Massenanteile", "Mass fractions")
            : t("Atomanteile", "Atomic fractions")
        }
      >
        {data.elements.map((element) => {
          const value = element[measure];
          return (
            <li key={element.symbol}>
              <span className="compositionSymbol">{element.symbol}</span>
              <span className="compositionName">
                {element.name}
                <span>
                  {element.count.toLocaleString(locale())}{" "}
                  {element.count === 1
                    ? t("Atom", "atom")
                    : t("Atome", "atoms")}
                </span>
              </span>
              <strong>{share(value)}</strong>
              <span className="compositionBar" aria-hidden="true">
                <span style={{ width: value + "%" }} />
              </span>
            </li>
          );
        })}
      </ul>
      <p>
        {t(
          "Aus der Idealformel berechnet. Deine Stufe kann davon abweichen.",
          "Calculated from the ideal formula. Your specimen may differ.",
        )}
      </p>
    </div>
  );
}
