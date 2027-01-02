import { useState } from "react";
import { Button, Spinner } from "@fluentui/react-components";
import {
  CheckmarkCircle20Filled,
  ChevronDown16Regular,
  ChevronLeft20Regular,
  ChevronRight20Regular,
  Warning20Regular,
} from "@fluentui/react-icons";
import { number, useQuery } from "./api";
import { t } from "./i18n";
import { fieldValue, targetLabels } from "./importFields";
import {
  previewFields,
  type Mapping,
  type Sample,
  type Review,
  type Table,
} from "./importMapping";

type Inspection = {
  table: Table;
  mapping: Mapping;
  edit: (index: number) => void;
};

function Notice({
  rows,
  text,
  table,
  mapping,
  edit,
}: Inspection & { rows: number[]; text: string }) {
  const [open, toggle] = useState(false);
  const [position, select] = useState(0);
  const row = rows[position];
  const { data, error } = useQuery<Sample>(
    "sampleTable",
    open ? { row, mapping } : null,
  );
  const size = 20;
  const offset = Math.floor(position / size) * size;
  const end = Math.min(offset + size, rows.length);
  return (
    <div className="importNotice">
      <button
        className="noticeHeading"
        type="button"
        aria-expanded={open}
        onClick={() => toggle(!open)}
      >
        <Warning20Regular aria-hidden="true" />
        <strong>
          {rows.length === 1
            ? t("Zeile ", "Row ") + number(row)
            : rows.length <= 3
              ? t("Zeilen ", "Rows ") + rows.map(number).join(", ")
              : t(
                  `${number(rows.length)} Zeilen`,
                  `${number(rows.length)} rows`,
                )}
        </strong>
        <span>{text}</span>
        <ChevronDown16Regular aria-hidden="true" />
      </button>
      {open && (
        <div className="noticeSource">
          {rows.length > 1 && (
            <div className="noticeRows">
              {rows.slice(offset, end).map((n, i) => (
                <Button
                  key={n}
                  size="small"
                  appearance={n === row ? "primary" : "secondary"}
                  aria-pressed={n === row}
                  aria-label={t("Zeile ", "Row ") + number(n)}
                  onClick={() => select(offset + i)}
                >
                  {number(n)}
                </Button>
              ))}
              {rows.length > size && (
                <div className="samplePager">
                  <Button
                    size="small"
                    appearance="subtle"
                    aria-label={t("Vorherige Zeilen", "Previous rows")}
                    icon={<ChevronLeft20Regular />}
                    disabledFocusable={!offset}
                    onClick={() => select(offset - size)}
                  />
                  {number(offset + 1)}–{number(end)} / {number(rows.length)}
                  <Button
                    size="small"
                    appearance="subtle"
                    aria-label={t("Nächste Zeilen", "Next rows")}
                    icon={<ChevronRight20Regular />}
                    disabledFocusable={end === rows.length}
                    onClick={() => select(end)}
                  />
                </div>
              )}
            </div>
          )}
          <div className="noticeTitle">
            <strong aria-live="polite">
              {t("Originaldaten aus Zeile ", "Original data from row ") +
                number(row)}
            </strong>
            <Button
              size="small"
              disabled={!data}
              onClick={() => data && edit(data.index)}
            >
              {t("Zuordnung ändern", "Edit mapping")}
            </Button>
          </div>
          {data ? (
            <dl className="noticeCells">
              {table.columns.map(({ name, letter }, i) => (
                <div key={letter}>
                  <dt>{name || letter}</dt>
                  <dd>{data.cells[i] || "–"}</dd>
                </div>
              ))}
            </dl>
          ) : error ? (
            <div role="alert">{error}</div>
          ) : (
            <Spinner
              size="tiny"
              label={t("Zeile wird geladen …", "Loading row…")}
            />
          )}
        </div>
      )}
    </div>
  );
}

export function ImportPreview({
  review,
  ...inspection
}: Inspection & { review: Review }) {
  const { mapping, table } = inspection;
  const labels = targetLabels();
  const fields = previewFields(mapping);
  const notices = [
    {
      rows: review.missing,
      text: review.legacy
        ? t(
            "Bisheriges Format. Auch Stufen ohne Mineral bleiben erhalten.",
            "Original format. Specimens without a mineral will be kept.",
          )
        : review.missing.length === 1
          ? t(
              "Kein Mineral. Die Zeile wird ausgelassen.",
              "Missing mineral. This row will be skipped.",
            )
          : t(
              "Kein Mineral. Diese Zeilen werden ausgelassen.",
              "Missing mineral. These rows will be skipped.",
            ),
    },
    {
      rows: review.duplicates,
      text: t(
        "Doppelte Nummer. Die Stufen bleiben getrennt.",
        "Duplicate number. The specimens will stay separate.",
      ),
    },
    {
      rows: review.invalid,
      text: t(
        "Betrag nicht lesbar. Der Text bleibt in den Originaldaten.",
        "Unreadable amount. The text stays in the original data.",
      ),
    },
    {
      rows: review.acquisition,
      text: t(
        "Erwerbsart oder Jahr ungültig. Die Angabe bleibt in den Originaldaten.",
        "Invalid acquisition type or year. The entry stays in the original data.",
      ),
    },
  ].filter((n) => n.rows.length);
  return (
    <section className="reviewData">
      <h2 className="reviewCount" id="importCount">
        {!notices.length && <CheckmarkCircle20Filled />}
        {table.count === 1
          ? review.specimens
            ? t("Eine Zeile wird übernommen", "One row will be imported")
            : t("Keine Zeile wird übernommen", "No rows will be imported")
          : t(
              review.specimens === 1
                ? `1 von ${number(table.count)} Zeilen wird übernommen`
                : `${number(review.specimens)} von ${number(table.count)} Zeilen werden übernommen`,
              `${number(review.specimens)} of ${number(table.count)} rows will be imported`,
            )}
      </h2>
      {notices.length > 0 && (
        <div id="importWarnings">
          {notices.map((n) => (
            <Notice key={n.text} {...inspection} {...n} />
          ))}
        </div>
      )}
      {!review.specimens && (
        <div className="importAttention">
          {t(
            "Gehe zurück und wähle eine Spalte mit Mineralnamen.",
            "Go back and select a column with mineral names.",
          )}
        </div>
      )}
      {!!review.rows.length && (
        <>
          <h2>
            {review.specimens > review.rows.length
              ? t(
                  `Vorschau der ersten ${review.rows.length} Stufen`,
                  `Preview of the first ${review.rows.length} specimens`,
                )
              : t("Vorschau der Stufen", "Specimen preview")}
          </h2>
          <section
            className="importGrid"
            // oxlint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- Horizontales Scrollen mit der Tastatur.
            tabIndex={0}
            aria-label={t("Stufen in der Vorschau", "Specimen preview")}
          >
            <table>
              <thead>
                <tr>
                  <th scope="col">{t("Zeile", "Row")}</th>
                  {fields.map((key) => (
                    <th key={key} scope="col" data-field={key}>
                      {labels[key]}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {review.rows.map(({ number: n, fields: f }) => (
                  <tr key={n}>
                    <th scope="row">{number(n)}</th>
                    {fields.map((key) => {
                      const flagged =
                        (key === "code" && review.duplicates.includes(n)) ||
                        (key === "value" && review.invalid.includes(n)) ||
                        (key === "mineral" && review.missing.includes(n));
                      return (
                        <td
                          key={key}
                          data-field={key}
                          className={flagged ? "importFlag" : undefined}
                        >
                          {flagged && (
                            <Warning20Regular
                              aria-label={t("Hinweis", "Warning")}
                            />
                          )}
                          {fieldValue(f, key) || "–"}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        </>
      )}
    </section>
  );
}

export function SheetPreview({ table }: { table: Table }) {
  return (
    <section
      className="importGrid"
      // oxlint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- Horizontales Scrollen mit der Tastatur.
      tabIndex={0}
      aria-label={t("Vorschau der Tabelle", "Spreadsheet preview")}
    >
      <table>
        <thead>
          <tr>
            <th scope="col">{number(table.header)}</th>
            {table.columns.map((c) => (
              <th key={c.letter} scope="col">
                {c.name || c.letter}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {table.preview.map((row) => (
            <tr key={row.number}>
              <th scope="row">{number(row.number)}</th>
              {table.columns.map((c, i) => (
                <td key={c.letter}>{row.cells[i]}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}
