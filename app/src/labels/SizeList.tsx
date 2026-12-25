import { useLayoutEffect, useRef, useState } from "react";
import { Button, Spinner } from "@fluentui/react-components";
import {
  ArrowReset20Regular,
  Checkmark16Regular,
  ChevronLeft20Regular,
  ChevronRight20Regular,
  Dismiss16Regular,
  Edit12Regular,
} from "@fluentui/react-icons";
import { number, useQuery, type Row } from "../api";
import { mm } from "./Controls";
import { boxSizes, type Sheet } from "./sheet";
import "./size-list.css";

type Size = { width: number; height: number };
type Props = {
  ids: number[];
  sheet: Sheet;
  sizes: ReadonlyMap<number, Size>;
  assign: (index: number, size: Size) => void;
  active: number;
  focus: (index: number) => void;
};

const pageSize = 10;

function parseMm(value: string) {
  const text = value.trim().replace(",", ".");
  const n = /^(?:\d+\.?\d*|\.\d+)$/.test(text) ? Number(text) : NaN;
  return Number.isFinite(n) && n > 0 ? n : undefined;
}

function CustomSize({
  size,
  apply,
  close,
}: {
  size: Size;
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
      {["Breite", "Höhe"].map((label, i) => (
        <label key={label} className="labelNumber">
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
        title="Maße übernehmen"
        aria-label="Maße übernehmen"
      />
      <Button
        type="button"
        size="small"
        appearance="subtle"
        icon={<Dismiss16Regular />}
        title="Abbrechen"
        aria-label="Eigene Maße abbrechen"
        onClick={close}
      />
      {(!width || !height) && (
        <small role="alert">Breite und Höhe müssen größer als 0 sein.</small>
      )}
    </form>
  );
}

export function SizeList({ ids, sheet, sizes, assign, active, focus }: Props) {
  const pages = Math.ceil(ids.length / pageSize);
  const page = Math.max(0, Math.min(pages - 1, Math.floor(active / pageSize)));
  const start = page * pageSize;
  const visible = ids.slice(start, start + pageSize);
  const { data: rows, error } = useQuery<Row[]>(
    "rows",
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

  if (!ids.length) return null;
  return (
    <div className="sizeList">
      {pages > 1 && (
        <div className="sizeJump">
          <Button
            size="small"
            appearance="subtle"
            icon={<ChevronLeft20Regular />}
            aria-label="Vorherige Stufen"
            disabled={!page}
            onClick={() => focus(start - pageSize)}
          />
          <label>
            Seite
            <input
              key={page}
              defaultValue={page + 1}
              inputMode="numeric"
              aria-label="Seite der Stufenliste"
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
            von {number(pages)}
          </label>
          <Button
            size="small"
            appearance="subtle"
            icon={<ChevronRight20Regular />}
            aria-label="Nächste Stufen"
            disabled={page >= pages - 1}
            onClick={() => focus(start + pageSize)}
          />
        </div>
      )}
      {error ? (
        <div role="alert">{error}</div>
      ) : !rows ? (
        <Spinner size="small" label="Stufen werden geladen …" />
      ) : rows.length !== visible.length ||
        rows.some((row, i) => row.id !== visible[i]) ? (
        <div role="alert">
          Die Sammlung hat sich geändert. Öffne den Editor erneut.
        </div>
      ) : (
        <ul aria-label="Etikettengrößen je Stufe">
          {rows.map(({ id, mineral, code }, i) => {
            const index = start + i;
            const selected = index === active;
            const open = selected && editing === index;
            const size = sizes.get(index) ?? sheet;
            const preset = boxSizes.findIndex(
              ([w, h]) => size.width === w && size.height === h,
            );
            const name =
              (mineral || "Ohne Namen") + " · " + (code || "Ohne Nummer");
            const dimensions = mm(size.width) + "×" + mm(size.height);
            const title =
              "Eigene Maße für " + name + " · " + dimensions + " mm";
            function choose(next: Size) {
              setEditing(undefined);
              assign(index, next);
            }
            return (
              <li
                key={id}
                ref={selected ? current : undefined}
                data-assigned={sizes.has(index) || undefined}
                aria-current={selected ? "true" : undefined}
              >
                <div className="sizeName">
                  <button
                    type="button"
                    className="plain"
                    title={name}
                    onClick={() => focus(index)}
                  >
                    <strong>{mineral || "Ohne Namen"}</strong>
                    <span>{code || "Ohne Nummer"}</span>
                  </button>
                  {sizes.has(index) && (
                    <button
                      className="plain"
                      type="button"
                      title="Standardgröße wiederherstellen"
                      aria-label={
                        "Standardgröße für " + name + " wiederherstellen"
                      }
                      onClick={() =>
                        choose({ width: sheet.width, height: sheet.height })
                      }
                    >
                      <ArrowReset20Regular />
                    </button>
                  )}
                </div>
                <fieldset
                  className="sizeOptions"
                  aria-label={"Maße für " + name + " in mm"}
                >
                  {boxSizes.map(([width, height], n) => (
                    <button
                      type="button"
                      key={width}
                      aria-pressed={preset === n}
                      title={width + " × " + height + " mm"}
                      onClick={() => choose({ width, height })}
                    >
                      {width}×{height}
                    </button>
                  ))}
                  <button
                    type="button"
                    title={title}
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
                    <span>{preset === -1 ? dimensions : "Eigene"}</span>
                    <Edit12Regular />
                  </button>
                </fieldset>
                {open && (
                  <CustomSize
                    size={size}
                    close={close}
                    apply={(next) => {
                      close();
                      assign(index, next);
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
