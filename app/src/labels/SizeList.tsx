import { t } from "../i18n.ts";
import { useLayoutEffect, useRef, useState, type KeyboardEvent } from "react";
import { Button, Checkbox, Select, Spinner } from "@fluentui/react-components";
import {
  ArrowReset20Regular,
  Checkmark16Regular,
  ChevronLeft20Regular,
  ChevronRight20Regular,
  Dismiss16Regular,
  Delete16Regular,
  Edit12Regular,
} from "@fluentui/react-icons";
import { number, useQuery, type LabelRow } from "../api";
import { formats, parseMm, type Size } from "./order";
import { mm } from "./Controls";
import { boxSizes, type Sheet } from "./sheet";
import "./size-list.css";

type Props = {
  ids: number[];
  sheet: Sheet;
  sizes: ReadonlyMap<number, Size>;
  savedSizes: Size[];
  manual: boolean;
  writing: boolean;
  assign: (ids: number[], size: Size | null) => void;
  remove: (ids: number[]) => void;
  active: number;
  focus: (index: number) => void;
};

const pageSize = 10;

function CustomSize({
  size,
  savedSizes,
  apply,
  close,
}: {
  size: Size;
  savedSizes?: Size[];
  apply: (next: Size) => void;
  close: () => void;
}) {
  const [w, setW] = useState(mm(size.width));
  const [h, setH] = useState(mm(size.height));
  const width = parseMm(w),
    height = parseMm(h);
  const first = useRef<HTMLInputElement>(null);
  useLayoutEffect(() => first.current?.focus({ preventScroll: true }), []);
  return (
    <form
      className="sizeCustom"
      onSubmit={(e) => {
        e.preventDefault();
        if (width && height) apply({ width, height });
      }}
    >
      {savedSizes && savedSizes.length > 0 && (
        <Select
          size="small"
          aria-label={t("Gespeichertes Dosenformat", "Saved box size")}
          value=""
          onChange={(_, data) => apply(savedSizes[Number(data.value)])}
        >
          <option value="" disabled>
            {t("Gespeichertes Format …", "Saved size …")}
          </option>
          {savedSizes.map((format, i) => (
            <option key={i} value={i}>
              {mm(format.width)} × {mm(format.height)} mm
            </option>
          ))}
        </Select>
      )}
      {[t("Breite", "Width"), t("Höhe", "Height")].map((label, i) => (
        <label key={i} className="labelNumber">
          {label}
          <span>
            <input
              ref={i ? undefined : first}
              inputMode="decimal"
              aria-label={label + " in mm"}
              value={i ? h : w}
              aria-invalid={!(i ? height : width)}
              onChange={(e) => (i ? setH : setW)(e.target.value)}
              onFocus={(e) => e.target.select()}
              onKeyDown={(e) => {
                if (e.key === "Escape") {
                  e.preventDefault();
                  e.stopPropagation();
                  close();
                }
              }}
            />
            mm
          </span>
        </label>
      ))}
      <Button
        type="submit"
        size="small"
        appearance="primary"
        icon={<Checkmark16Regular />}
        disabled={!width || !height}
        title={t("Maße übernehmen", "Apply dimensions")}
        aria-label={t("Maße übernehmen", "Apply dimensions")}
      />
      <Button
        type="button"
        size="small"
        appearance="subtle"
        icon={<Dismiss16Regular />}
        title={t("Abbrechen", "Cancel")}
        aria-label={t("Eigene Maße abbrechen", "Cancel custom dimensions")}
        onClick={close}
      />
      {(!width || !height) && (
        <small role="alert">
          {t(
            "Breite und Höhe müssen über 0 und höchstens 5.080 mm sein.",
            "Width and height must be greater than 0 and at most 5,080 mm.",
          )}
        </small>
      )}
    </form>
  );
}

export function SizeList({
  ids,
  sheet,
  sizes,
  savedSizes,
  manual,
  writing,
  assign,
  remove,
  active,
  focus,
}: Props) {
  const [picked, pick] = useState<ReadonlySet<number>>(() => new Set());
  const [batch, editBatch] = useState(false);
  const choices = formats(savedSizes);
  function chooseSize(choice: string) {
    if (choice === "custom") {
      editBatch(true);
      return;
    }
    editBatch(false);
    assign([...picked], choice === "default" ? null : choices[Number(choice)]);
  }
  const count = picked.size;
  const pages = Math.ceil(ids.length / pageSize);
  const page = Math.max(0, Math.min(pages - 1, Math.floor(active / pageSize)));
  const start = page * pageSize;
  const visible = ids.slice(start, start + pageSize);
  const { data: rows, error } = useQuery<LabelRow[]>(
    "labelRows",
    visible.length ? { ids: visible } : null,
  );
  const [editing, setEditing] = useState<number>();
  const current = useRef<HTMLLIElement>(null);
  const custom = useRef<HTMLButtonElement>(null);
  const previous = useRef(0);
  if (editing !== undefined && editing !== active) setEditing(undefined);
  useLayoutEffect(() => {
    if (
      current.current &&
      (previous.current !== active || editing === active)
    ) {
      current.current.scrollIntoView({ block: "nearest" });
      previous.current = active;
    }
  }, [active, editing, rows]);

  function close() {
    setEditing(undefined);
    custom.current?.focus({ preventScroll: true });
  }

  function shortcut(event: KeyboardEvent<HTMLElement>) {
    if (
      manual ||
      writing ||
      event.altKey ||
      event.metaKey ||
      event.ctrlKey ||
      event.shiftKey ||
      event.nativeEvent.isComposing ||
      !["1", "2", "3"].includes(event.key)
    )
      return;
    const target = event.target;
    if (
      !(target instanceof HTMLElement) ||
      target.closest(
        "input:not([type=checkbox]),select,textarea,[contenteditable]",
      )
    )
      return;
    const row = target.closest<HTMLElement>("[data-index]");
    const index = row ? Number(row.dataset.index) : active;
    event.preventDefault();
    if (!count) focus(index);
    assign(count ? [...picked] : [ids[index]], choices[Number(event.key) - 1]);
  }
  if (!ids.length) return null;
  const keys = manual
    ? {}
    : { onKeyDown: shortcut, "aria-keyshortcuts": "1 2 3" };
  return (
    <div className="sizeList" aria-busy={writing}>
      <div className="sizeHeader">
        <div className="sizeBatch">
          <Checkbox
            {...keys}
            checked={count === ids.length || (count ? "mixed" : false)}
            label={
              count
                ? number(count) + t(" markiert", " selected")
                : t("Alle", "All") + " (" + number(ids.length) + ")"
            }
            aria-label={t(
              "Alle Stufen im Auftrag markieren",
              "Select all specimens in job",
            )}
            onChange={() => {
              pick(new Set(count ? [] : ids));
              editBatch(false);
            }}
          />
          <Button
            appearance="subtle"
            size="small"
            icon={<Delete16Regular />}
            disabled={writing}
            onClick={() => remove(count ? [...picked] : ids)}
          >
            {count ? t("Entfernen", "Remove") : t("Liste leeren", "Clear list")}
          </Button>
        </div>
        {!manual && count > 0 && (
          <div className="batchSize">
            <Select
              size="small"
              aria-label={t(
                "Größe für markierte Stufen",
                "Size for selected specimens",
              )}
              value=""
              disabled={writing}
              onChange={(_, data) => chooseSize(data.value)}
            >
              <option value="" disabled>
                {t("Größe für Markierte …", "Size for selection …")}
              </option>
              {choices.map(({ width, height }, i) => (
                <option key={i} value={i}>
                  {mm(width)} × {mm(height)} mm{i < 3 ? " · " + (i + 1) : ""}
                </option>
              ))}
              <option value="custom">
                {t("Eigene Maße …", "Custom dimensions …")}
              </option>
              <option value="default">
                {t("Standardgröße verwenden", "Use default size")}
              </option>
            </Select>
            {batch && (
              <CustomSize
                size={sheet}
                close={() => editBatch(false)}
                apply={(size) => {
                  editBatch(false);
                  assign([...picked], size);
                }}
              />
            )}
          </div>
        )}
        {pages > 1 && (
          <div className="sizeJump">
            <Button
              size="small"
              appearance="subtle"
              icon={<ChevronLeft20Regular />}
              aria-label={t("Vorherige Stufen", "Previous specimens")}
              disabled={!page}
              onClick={() => focus(start - pageSize)}
            />
            <label>
              {t("Seite", "Page")}
              <input
                key={page}
                defaultValue={page + 1}
                inputMode="numeric"
                aria-label={t("Seite der Stufenliste", "Specimen list page")}
                onFocus={(e) => e.target.select()}
                onBlur={(e) => {
                  const next = Number(e.currentTarget.value);
                  e.currentTarget.value = String(page + 1);
                  if (
                    Number.isInteger(next) &&
                    next >= 1 &&
                    next <= pages &&
                    next !== page + 1
                  )
                    focus((next - 1) * pageSize);
                }}
                onKeyDown={(e) => {
                  if (e.key !== "Enter" && e.key !== "Escape") return;
                  e.preventDefault();
                  if (e.key === "Escape")
                    e.currentTarget.value = String(page + 1);
                  e.currentTarget.blur();
                }}
              />
              {t("von", "of")} {number(pages)}
            </label>
            <Button
              size="small"
              appearance="subtle"
              icon={<ChevronRight20Regular />}
              aria-label={t("Nächste Stufen", "Next specimens")}
              disabled={page >= pages - 1}
              onClick={() => focus(start + pageSize)}
            />
          </div>
        )}
      </div>
      {error ? (
        <div role="alert">{error}</div>
      ) : !rows ? (
        <Spinner
          size="small"
          label={t("Stufen werden geladen …", "Loading specimens …")}
        />
      ) : rows.length !== visible.length ||
        rows.some((row, i) => row.id !== visible[i]) ? (
        <div role="alert">
          {t(
            "Die Sammlung hat sich geändert. Öffne den Editor erneut.",
            "The collection has changed. Reopen the editor.",
          )}
        </div>
      ) : (
        <ul
          aria-label={t("Etikettengrößen je Stufe", "Label sizes by specimen")}
        >
          {rows.map(({ id, mineral, code }, i) => {
            const index = start + i;
            const selected = index === active;
            const open = selected && editing === index;
            const size = sizes.get(index) ?? sheet;
            const preset = boxSizes.findIndex(
              ([w, h]) => size.width === w && size.height === h,
            );
            const name =
              (mineral || t("Ohne Namen", "Unnamed")) +
              " · " +
              (code || t("Ohne Nummer", "No number"));
            const dimensions = mm(size.width) + "×" + mm(size.height);
            const title =
              t("Eigene Maße für ", "Custom dimensions for ") +
              name +
              " · " +
              dimensions +
              " mm";
            function choose(next: Size | null) {
              setEditing(undefined);
              focus(index);
              assign([id], next);
            }
            return (
              <li
                key={id}
                ref={selected ? current : undefined}
                data-index={index}
                data-assigned={sizes.has(index) || undefined}
                aria-current={selected ? "true" : undefined}
              >
                <div className="sizeName">
                  <Checkbox
                    {...keys}
                    checked={picked.has(id)}
                    aria-label={t("Markieren", "Select") + " · " + name}
                    onChange={() => {
                      const next = new Set(picked);
                      if (next.has(id)) next.delete(id);
                      else next.add(id);
                      pick(next);
                      focus(index);
                      if (!next.size) editBatch(false);
                    }}
                  />
                  <button
                    type="button"
                    className="plain"
                    title={name}
                    {...keys}

                    onClick={() => focus(index)}
                  >
                    <strong>{mineral || t("Ohne Namen", "Unnamed")}</strong>
                    <span>{code || t("Ohne Nummer", "No number")}</span>
                  </button>
                  {!manual && sizes.has(index) && (
                    <button
                      className="plain"
                      type="button"
                      title={t(
                        "Standardgröße wiederherstellen",
                        "Restore default size",
                      )}
                      aria-label={t(
                        `Standardgröße für ${name} wiederherstellen`,
                        `Restore default size for ${name}`,
                      )}
                      onClick={() => choose(null)}
                    >
                      <ArrowReset20Regular />
                    </button>
                  )}
                  <button
                    type="button"
                    className="plain"
                    aria-label={t("Entfernen", "Remove") + " · " + name}
                    title={t(
                      "Aus der Etikettenliste entfernen",
                      "Remove from the label list",
                    )}
                    onClick={() => remove([id])}
                  >
                    <Dismiss16Regular />
                  </button>
                </div>
                {!manual && (
                  <fieldset
                    className="sizeOptions"
                    disabled={writing}
                    aria-label={t(
                      `Maße für ${name} in mm`,
                      `Dimensions for ${name} in mm`,
                    )}
                  >
                    {boxSizes.map(([width, height], n) => (
                      <button
                        type="button"
                        key={width}

                        onKeyDown={shortcut}
                        aria-keyshortcuts={String(n + 1)}
                        aria-pressed={preset === n}
                        title={
                          width +
                          " × " +
                          height +
                          " mm · " +
                          t("Taste ", "Key ") +
                          (n + 1)
                        }
                        onClick={() => choose({ width, height })}
                      >
                        {width}×{height}
                      </button>
                    ))}
                    <button
                      type="button"
                      title={title}
                      {...keys}
                      aria-label={title}
                      ref={selected ? custom : undefined}
                      aria-pressed={preset === -1}
                      aria-expanded={open}
                      onClick={() => {
                        if (open) close();
                        else {
                          focus(index);
                          setEditing(index);
                        }
                      }}
                    >
                      <span>
                        {preset === -1 ? dimensions : t("Eigene", "Custom")}
                      </span>
                      <Edit12Regular />
                    </button>
                  </fieldset>
                )}
                {!manual && open && (
                  <CustomSize
                    size={size}
                    savedSizes={savedSizes}
                    close={close}
                    apply={(next) => {
                      close();
                      assign([id], next);
                    }}
                  />
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
