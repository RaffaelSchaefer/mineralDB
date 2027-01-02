import { useState } from "react";
import {
  Button,
  Field,
  Input,
  Select,
  Spinner,
} from "@fluentui/react-components";
import {
  ArrowRight16Regular,
  ChevronLeft20Regular,
  ChevronDown16Regular,
  ChevronRight16Regular,
  ChevronRight20Regular,
  Image20Regular,
  Warning20Regular,
} from "@fluentui/react-icons";
import { number, useQuery } from "./api";
import { t } from "./i18n";
import { fieldValue, targetLabels } from "./importFields";
import {
  assign,
  mappedColumns,
  previewFields,
  reorder,
  type Table,
  type Target,
  type Mapping,
  type Sample,
} from "./importMapping";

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

type ColumnProps = {
  table: Table;
  mapping: Mapping;
  change: (m: Mapping) => void;
};

function MineralPicker({ table, mapping, change }: ColumnProps) {
  return (
    <Field
      label={t(
        "Welche Spalte enthält das Mineral?",
        "Which column contains the mineral?",
      )}
      required
    >
      <Select
        value=""
        onChange={(event, d) => {
          const index = Number(d.value);
          // Das Auswahlfeld verschwindet nach der Zuordnung.
          event.currentTarget
            .closest("dialog")
            ?.querySelector<HTMLSelectElement>("#importColumn-" + index)
            ?.focus();
          change(assign(mapping, index, "mineral"));
        }}
      >
        <option value="" disabled>
          {t("Spalte auswählen", "Choose a column")}
        </option>
        {table.columns.map(({ name, letter }, i) => (
          <option value={i} key={i}>
            {letter} – {name || t("Ohne Überschrift", "No heading")}
          </option>
        ))}
      </Select>
    </Field>
  );
}

function SpecimenPreview({
  sample,
  table,
  mapping,
  active,
}: {
  active?: Target;
  sample: Sample;
  table: Table;
  mapping: Mapping;
}) {
  const { fields, links, cells } = sample;
  if (!fields)
    return (
      <div className="importAttention">
        <Warning20Regular />
        {t(
          "Das Mineral fehlt. Diese Zeile wird ausgelassen.",
          "The mineral is missing. This row will be skipped.",
        )}
      </div>
    );
  const labels = targetLabels();
  const original = mapping.columns.filter(
    (c) => c.target === "skip" && cells[c.index]?.trim(),
  );
  return (
    <>
      <div className="sampleName">
        <strong data-active={active === "mineral"}>
          {fields.mineral || t("Ohne Mineral", "No mineral")}
        </strong>
        {fields.code && (
          <span data-active={active === "code"}>{fields.code}</span>
        )}
      </div>
      <dl className="sampleFields">
        {previewFields(mapping).map((field) => {
          if (field === "code" || field === "mineral") return null;
          const value = fieldValue(fields, field);
          if (!value && !(field === "value" && sample.invalid)) return null;
          return (
            <div key={field} data-active={active === field}>
              <dt>{labels[field]}</dt>
              <dd>{value || t("Betrag nicht lesbar", "Unreadable amount")}</dd>
            </div>
          );
        })}
      </dl>
      {links > 0 && (
        <div className="samplePhotos" data-active={active === "photo"}>
          <Image20Regular />
          {links === 1
            ? t("1 Fotoverweis", "1 photo reference")
            : t(
                `${number(links)} Fotoverweise`,
                `${number(links)} photo references`,
              )}
        </div>
      )}
      {sample.acquisition && (
        <div className="importAttention">
          <Warning20Regular />
          {t(
            "Prüfe Erwerbsart und Jahr.",
            "Check the acquisition type and year.",
          )}
        </div>
      )}
      {original.length > 0 && (
        <div className="sampleOriginal" data-active={active === "skip"}>
          <strong>{labels.skip}</strong>
          <dl className="sampleFields">
            {original.map(({ index }) => (
              <div key={index}>
                <dt>
                  {table.columns[index].name || table.columns[index].letter}
                </dt>
                <dd>{cells[index]}</dd>
              </div>
            ))}
          </dl>
        </div>
      )}
    </>
  );
}

export function ImportColumns({
  table,
  mapping,
  change,
  index,
  selectRow,
}: ColumnProps & { index: number; selectRow: (index: number) => void }) {
  const labels = targetLabels();
  const { targets, groups } = mappedColumns(mapping);
  const [focusedColumn, setFocusedColumn] = useState<number>();
  const active =
    focusedColumn === undefined ? undefined : targets[focusedColumn];
  const [expanded, expand] = useState(false);
  const hasMineral = groups.has("mineral");
  const { data: sample, error } = useQuery<Sample>(
    "sampleTable",
    hasMineral ? { mapping, index } : null,
  );
  const source = sample ?? table.preview[hasMineral ? index : 0];
  return (
    <div className="mappingLayout">
      <div className="columnMapping scroll">
        <div className="mapRow mapHead" aria-hidden="true">
          <span>{t("Tabellenspalte", "Source column")}</span>
          <span>
            {source
              ? t(
                  `Zeile ${number(source.number)}`,
                  `Row ${number(source.number)}`,
                )
              : t("Beispiel", "Example")}
          </span>
          <ArrowRight16Regular />
          <span>
            {t("Feld in Crystal journey", "Field in Crystal journey")}
          </span>
        </div>
        {table.columns.map(({ name, letter, hasLinks }, i) => {
          const target = targets[i];
          const group = groups.get(target);
          const combined = group && group.length > 1;
          const last = group && i === Math.max(...group);
          const title = t("Spalte ", "Column ") + letter + " " + name;
          const linkSkipped =
            hasLinks && target === "skip" && !(table.legacy && i === 10);
          return (
            <div
              className="mapEntry"
              key={i}
              data-active={
                target === active && (combined || i === focusedColumn)
              }
              onFocus={() => setFocusedColumn(i)}
              onBlur={() => setFocusedColumn(undefined)}
            >
              <div className="mapRow">
                <div className="columnName">
                  <span>{letter}</span>
                  <strong>{name || t("Ohne Überschrift", "No heading")}</strong>
                </div>
                <span className="columnSample" id={"sample-" + i}>
                  {source?.cells[i] || "–"}
                </span>
                <ArrowRight16Regular aria-hidden="true" />
                <div className="mapTarget">
                  <Select
                    id={"importColumn-" + i}
                    aria-label={t("Feld für ", "Field for ") + title}
                    aria-describedby={
                      "sample-" + i + (linkSkipped ? " link-" + i : "")
                    }
                    value={target}
                    onChange={(_, d) =>
                      change(assign(mapping, i, d.value as Target))
                    }
                  >
                    {Object.entries(labels).map(([key, label]) => (
                      <option key={key} value={key}>
                        {key === "mineral"
                          ? t("Mineral (Pflichtfeld)", "Mineral (required)")
                          : label}
                      </option>
                    ))}
                  </Select>
                  {combined && (
                    <Select
                      className="mapPosition"
                      aria-label={
                        t("Position im Feld ", "Position in ") +
                        labels[target] +
                        ", " +
                        title
                      }
                      value={group.indexOf(i)}
                      onChange={(_, d) =>
                        change(reorder(mapping, i, Number(d.value)))
                      }
                    >
                      {group.map((_, pos) => (
                        <option value={pos} key={pos}>
                          {t(
                            `${number(pos + 1)}. Teil`,
                            `Part ${number(pos + 1)}`,
                          )}
                        </option>
                      ))}
                    </Select>
                  )}
                  {last && target === "value" && !combined && (
                    <Currency mapping={mapping} change={change} />
                  )}
                </div>
              </div>
              {combined && last && (
                <div className="mapSeparator">
                  <Separator
                    key={target}
                    label={labels[target]}
                    value={mapping.separators[target] ?? ", "}
                    change={(s) =>
                      change({
                        ...mapping,
                        separators: { ...mapping.separators, [target]: s },
                      })
                    }
                  />
                  {target === "value" && (
                    <Currency mapping={mapping} change={change} />
                  )}
                </div>
              )}
              {linkSkipped && (
                <div className="importAttention" id={"link-" + i}>
                  <Warning20Regular />
                  {t(
                    "Nur der Text bleibt erhalten. Wähle „Fotoverweis“, um verlinkte Bilder zu übernehmen.",
                    "Only the text is kept. Choose “Photo reference” to include linked images.",
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>
      <section
        className="importAside scroll"
        data-expanded={expanded || !hasMineral || sample?.fields === null}
        aria-label={t("Stufenvorschau", "Specimen preview")}
      >
        <div className="sampleHeading">
          <h2>{t("Stufenvorschau", "Specimen preview")}</h2>
          {hasMineral && sample?.fields !== null && (
            <Button
              className="toggleSample"
              appearance="subtle"
              aria-expanded={expanded}
              icon={
                expanded ? <ChevronDown16Regular /> : <ChevronRight16Regular />
              }
              onClick={(event) => {
                if (!expanded)
                  event.currentTarget
                    .closest(".importBody")
                    ?.scrollTo({ top: 0 });
                expand(!expanded);
              }}
            >
              {t("Vorschau", "Preview")}
            </Button>
          )}
          {hasMineral && (
            <div className="samplePager">
              <Button
                appearance="subtle"
                size="small"
                icon={<ChevronLeft20Regular />}
                aria-label={t("Vorherige Datenzeile", "Previous data row")}
                disabledFocusable={index === 0}
                onClick={() => selectRow(index - 1)}
              />
              <span>
                {source
                  ? t(
                      `Zeile ${number(source.number)}`,
                      `Row ${number(source.number)}`,
                    )
                  : "…"}
              </span>
              <Button
                appearance="subtle"
                size="small"
                icon={<ChevronRight20Regular />}
                aria-label={t("Nächste Datenzeile", "Next data row")}
                disabledFocusable={index >= table.count - 1}
                onClick={() => selectRow(index + 1)}
              />
            </div>
          )}
        </div>
        {!hasMineral ? (
          <MineralPicker table={table} mapping={mapping} change={change} />
        ) : (
          <div aria-live="polite" aria-busy={!sample && !error}>
            {error ? (
              <div role="alert">{error}</div>
            ) : sample ? (
              <SpecimenPreview
                sample={sample}
                active={active}
                table={table}
                mapping={mapping}
              />
            ) : (
              <Spinner
                size="tiny"
                label={t("Vorschau wird erstellt …", "Preparing preview…")}
              />
            )}
          </div>
        )}
      </section>
    </div>
  );
}

function Currency({
  mapping,
  change,
}: Pick<ColumnProps, "mapping" | "change">) {
  return (
    <Select
      className="mapCurrency"
      aria-label={t("Währung für Wert", "Value currency")}
      value={mapping.currency}
      onChange={(_, d) =>
        change({ ...mapping, currency: d.value === "DM" ? "DM" : "EUR" })
      }
    >
      <option value="EUR">{t("EUR", "EUR")}</option>
      <option value="DM">{t("DM", "DM")}</option>
    </Select>
  );
}
