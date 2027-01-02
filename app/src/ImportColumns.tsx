import { useState } from "react";
import { Field, Input, Select } from "@fluentui/react-components";
import { number } from "./api";
import { t } from "./i18n";
import {
  reorder,
  type Table,
  type Target,
  type Mapping,
} from "./importMapping";

export function targetLabels(): Record<Target, string> {
  return {
    skip: t("Auslassen", "Skip"),
    code: t("Nummer", "Number"),
    mineral: t("Mineral", "Mineral"),
    place: t("Fundort", "Locality"),
    companions: t("Paragenese", "Associated minerals"),
    form: t("Ausprägung", "Habit"),
    kind: t("Erwerbsart", "Acquisition type"),
    source: t("Quelle", "Source"),
    year: t("Jahr", "Year"),
    found: t("Funddatum", "Date found"),
    bought: t("Kaufdatum", "Purchase date"),
    traded: t("Tauschdatum", "Trade date"),
    price: t("Kauf-/Tauschpreis", "Purchase or trade price"),
    value: t("Wert", "Value"),
    photo: t("Fotoverweis", "Photo reference"),
  };
}

function Separator({
  label,
  value,
  change,
}: {
  label: string;
  value: string;
  change: (s: string) => void;
}) {
  const options = [
    [", ", t("Komma und Leerzeichen", "Comma and space")],
    [" ", t("Leerzeichen", "Space")],
    ["; ", t("Semikolon und Leerzeichen", "Semicolon and space")],
    [" / ", t("Schrägstrich", "Slash")],
    ["\n", t("Zeilenumbruch", "Line break")],
    ["", t("Kein Trennzeichen", "None")],
  ];
  const [custom, setCustom] = useState(!options.some(([k]) => k === value));
  return (
    <>
      <Field label={t("Trennzeichen für " + label, "Separator for " + label)}>
        <Select
          value={custom ? "custom" : value}
          onChange={(_, d) => {
            setCustom(d.value === "custom");
            change(d.value === "custom" ? "" : d.value);
          }}
        >
          {options.map(([k, text]) => (
            <option key={k} value={k}>
              {text}
            </option>
          ))}
          <option value="custom">{t("Eigenes …", "Custom…")}</option>
        </Select>
      </Field>
      {custom && (
        <Field
          label={t(
            "Eigenes Trennzeichen für " + label,
            "Custom separator for " + label,
          )}
        >
          <Input
            value={value}
            maxLength={16}
            onChange={(_, d) => change(d.value)}
          />
        </Field>
      )}
    </>
  );
}

export function ImportColumns({
  table,
  mapping,
  change,
}: {
  table: Table;
  mapping: Mapping;
  change: (m: Mapping) => void;
}) {
  const labels = targetLabels();
  const targets: Target[] = [];
  const groups = new Map<Target, number[]>();
  for (const { index, target } of mapping.columns) {
    targets[index] = target;
    if (target === "skip" || target === "photo") continue;
    if (!groups.has(target)) groups.set(target, []);
    groups.get(target)!.push(index);
  }
  const combined = [...groups].filter(([, cols]) => cols.length > 1);
  const hasOrder = combined.length > 0;
  return (
    <>
      {(hasOrder || groups.has("value")) && (
        <div className="importControls">
          {combined.map(([key]) => (
            <Separator
              key={key}
              label={labels[key]}
              value={mapping.separators[key] ?? ", "}
              change={(s) =>
                change({
                  ...mapping,
                  separators: { ...mapping.separators, [key]: s },
                })
              }
            />
          ))}
          {groups.has("value") && (
            <Field label={t("Währung für Wert", "Value currency")}>
              <Select
                value={mapping.currency}
                onChange={(_, d) =>
                  change({
                    ...mapping,
                    currency: d.value === "DM" ? "DM" : "EUR",
                  })
                }
              >
                <option value="EUR">{t("Euro (EUR)", "Euro (EUR)")}</option>
                <option value="DM">
                  {t("Deutsche Mark (DM)", "Deutsche mark (DM)")}
                </option>
              </Select>
            </Field>
          )}
        </div>
      )}
      <div className={"columnMapping" + (hasOrder ? " withOrder" : "")}>
        <div className="mapRow mapHead" aria-hidden="true">
          <span>{t("Spalte", "Column")}</span>
          <span>{t("Beispiel", "Example")}</span>
          <span>
            {t("Feld in Crystal journey", "Field in Crystal journey")}
          </span>
          {hasOrder && <span>{t("Reihenfolge", "Order")}</span>}
        </div>
        {table.columns.map(({ name, letter, sample }, index) => {
          const target = targets[index];
          const group = groups.get(target);
          const title = t("Spalte ", "Column ") + letter + " " + name;
          return (
            <div key={index} className="mapRow">
              <div className="columnName">
                <span>{letter}</span>
                <strong>{name || t("Ohne Überschrift", "No heading")}</strong>
              </div>
              <span className="columnSample" id={"sample-" + index}>
                {sample || "–"}
              </span>
              <Select
                aria-label={t("Feld für ", "Field for ") + title}
                aria-describedby={"sample-" + index}
                value={target}
                onChange={(_, d) =>
                  change({
                    ...mapping,
                    columns: mapping.columns.map((c) =>
                      c.index === index
                        ? { index, target: d.value as Target }
                        : c,
                    ),
                  })
                }
              >
                {Object.entries(labels).map(([key, label]) => (
                  <option key={key} value={key}>
                    {label}
                  </option>
                ))}
              </Select>
              {group && group.length > 1 && (
                <Select
                  aria-label={
                    t("Position im Feld ", "Position in ") +
                    labels[target] +
                    ", " +
                    title
                  }
                  value={group.indexOf(index)}
                  onChange={(_, d) =>
                    change(reorder(mapping, index, Number(d.value)))
                  }
                >
                  {group.map((_, i) => (
                    <option key={i} value={i}>
                      {number(i + 1)} / {number(group.length)}
                    </option>
                  ))}
                </Select>
              )}
            </div>
          );
        })}
      </div>
    </>
  );
}
