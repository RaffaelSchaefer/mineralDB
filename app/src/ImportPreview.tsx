import { useState } from "react";
import { Button } from "@fluentui/react-components";
import {
  ChevronLeft20Regular,
  ChevronRight20Regular,
  Warning20Regular,
} from "@fluentui/react-icons";
import { amount, number } from "./api";
import { t } from "./i18n";
import { acquisitionKind } from "./search";
import { targetLabels } from "./ImportColumns";
import type { Review, Table, Mapping } from "./importMapping";

function Notice({ rows, text }: { rows: number[]; text: string }) {
  const [offset, setOffset] = useState(0);
  if (!rows.length) return null;
  const size = 20;
  const end = Math.min(offset + size, rows.length);
  return (
    <div className="importNotice">
      <Warning20Regular aria-hidden="true" />
      <div>
        <strong>{text}</strong>
        <div aria-live="polite">
          {rows.length === 1 ? t("Zeile", "Row") : t("Zeilen", "Rows")}{" "}
          {rows.slice(offset, end).map(number).join(", ")}
        </div>
        {rows.length > size && (
          <div className="tools">
            <Button
              size="small"
              aria-label={t("Vorherige Zeilen", "Previous rows")}
              icon={<ChevronLeft20Regular />}
              disabled={offset === 0}
              onClick={() => setOffset(offset - size)}
            />
            {number(offset + 1)}–{number(end)} / {number(rows.length)}
            <Button
              size="small"
              aria-label={t("Nächste Zeilen", "Next rows")}
              icon={<ChevronRight20Regular />}
              disabled={end === rows.length}
              onClick={() => setOffset(end)}
            />
          </div>
        )}
      </div>
    </div>
  );
}

export function ImportPreview({
  review,
  mapping,
}: {
  review: Review;
  mapping: Mapping;
}) {
  const labels = targetLabels();
  const targets = new Set(mapping.columns.map((c) => c.target));
  const derived =
    targets.has("found") || targets.has("bought") || targets.has("traded");
  const fields = (
    [
      "code",
      "mineral",
      "place",
      "companions",
      "form",
      "kind",
      "source",
      "year",
      "price",
      "value",
    ] as const
  ).filter(
    (key) =>
      targets.has(key) || (derived && ["kind", "source", "year"].includes(key)),
  );
  return (
    <>
      <div id="importWarnings">
        <Notice
          rows={review.missing}
          text={
            review.legacy
              ? t(
                  "Stufen ohne Mineral werden übernommen.",
                  "Specimens without a mineral will be imported.",
                )
              : t(
                  "Zeilen ohne Mineral werden ausgelassen.",
                  "Rows without a mineral will be skipped.",
                )
          }
        />
        <Notice
          rows={review.duplicates}
          text={t(
            "Doppelte Nummern bleiben erhalten.",
            "Duplicate numbers will be kept.",
          )}
        />
        <Notice
          rows={review.invalid}
          text={t(
            "Unlesbare Beträge bleiben nur in den Originaldaten.",
            "Unreadable amounts will be kept only in the original data.",
          )}
        />
        <Notice
          rows={review.acquisition}
          text={t(
            "Unbekannte Erwerbsarten oder ungültige Jahre bleiben nur in den Originaldaten.",
            "Unrecognized acquisition types or invalid years will be kept only in the original data.",
          )}
        />
      </div>
      {!!review.rows.length && (
        <section
          className="importGrid"
          // oxlint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- Horizontales Scrollen mit der Tastatur.
          tabIndex={0}
          aria-label={t("Stufen in der Vorschau", "Specimen preview")}
        >
          <table>
            {review.specimens > review.rows.length && (
              <caption>
                {t(
                  `Vorschau der ersten ${review.rows.length} Stufen`,
                  `Preview of the first ${review.rows.length} specimens`,
                )}
              </caption>
            )}
            <thead>
              <tr>
                <th scope="col">{t("Zeile", "Row")}</th>
                {fields.map((key) => (
                  <th key={key} scope="col">
                    {labels[key]}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {review.rows.map(({ number: n, fields: f }) => (
                <tr key={n}>
                  <th scope="row">{number(n)}</th>
                  {fields.map((key) => (
                    <td key={key}>
                      {(key === "value"
                        ? amount(f)
                        : key === "kind"
                          ? acquisitionKind(f.kind)
                          : f[key]) || "–"}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}
    </>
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
