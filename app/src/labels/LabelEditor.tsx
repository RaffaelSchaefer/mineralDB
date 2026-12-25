import { t } from "../i18n.ts";
import { useEffect, useEffectEvent, useState } from "react";
import { Button, Spinner } from "@fluentui/react-components";
import {
  ArrowLeft20Regular,
  ArrowRedo20Regular,
  ArrowUndo20Regular,
  Save20Regular,
  TableSimple20Regular,
} from "@fluentui/react-icons";
import { useQuery, type LabelRow } from "../api";
import { EditorToolbar } from "./EditorToolbar";
import { Canvas, Artwork } from "./Artwork";
import { boxSizes } from "./sheet";
import { printPreferences } from "./order";
import {
  BoxControls,
  DesignControls,
  Position,
  BoxSize,
  Numeric,
} from "./Controls";
import { arrange, drawLabel, type Item, type Design } from "./design";
import { type Metrics } from "./fonts";
import { specimen } from "./specimen";
import {
  designName,
  nameError,
  unusedName,
  type Draft,
  type Saved,
} from "./templates";
import { Modal, Pager, TinyText, sample } from "./UI";
import type { Guides } from "./alignment";

export default function LabelEditor({
  initial,
  initialRow,
  templates,
  ids,
  metrics,
  save,
  back,
  mark,
}: {
  initial: Draft;
  initialRow: number;
  templates: Saved[];
  ids?: number[];
  metrics: Metrics;
  save: (draft: Saved) => void;
  back: () => void;
  mark: (dirty: boolean) => void;
}) {
  const [history, setHistory] = useState(() => ({
    past: [] as Draft[],
    current: initial,
    future: [] as Draft[],
  }));
  const { past, current, future } = history;
  const { design, sheet } = current;
  const [startName] = useState(
    () =>
      initial.name ??
      unusedName(
        initial.design.preset === "Leere Fläche"
          ? t("Mein Design", "My design")
          : designName(initial) + t(" – Kopie", " – Copy"),
        templates,
      ),
  );
  const [name, setName] = useState(startName);
  const error = nameError(name, templates, initial.name);
  const [selection, select] = useState(-1);
  const [row, setRow] = useState(initialRow);
  const [guides, setGuides] = useState<Guides>({
    axes: true,
    grid: 0,
    snap: true,
  });
  const [custom, setCustom] = useState(false);
  const [sizes] = useState(() => printPreferences().sizes);
  const [compare, showComparison] = useState(false);
  const [notice, report] = useState("");
  const changed = current !== initial || name !== startName;
  useEffect(() => {
    mark(changed);
    return () => mark(false);
  }, [changed, mark]);
  const { data, error: loadError } = useQuery<LabelRow[]>(
    "labelRows",
    ids?.length ? { ids: [ids[row]] } : null,
  );
  const entry = ids?.length ? data?.[0] && specimen(data[0]) : sample();
  const valid =
    sheet.width > 0 &&
    sheet.height > 0 &&
    sheet.width <= 5080 &&
    sheet.height <= 5080;
  const boxes = valid ? arrange(design, sheet) : [];
  const label =
    valid && entry
      ? drawLabel(current, boxes, entry, metrics.measure)
      : undefined;
  const focused = design.items[selection]?.visible ? selection : -1;
  function change(next: Draft) {
    report("");
    setHistory({
      past: [...past.slice(-49), current],
      current: next,
      future: [],
    });
  }
  function travel(backwards: boolean) {
    const target = backwards ? past.at(-1) : future[0];
    if (!target) return;
    setHistory({
      past: backwards ? past.slice(0, -1) : [...past, current],
      current: target,
      future: backwards ? [current, ...future] : future.slice(1),
    });
  }
  function patch(values: Partial<Design>) {
    change({ ...current, design: { ...design, ...values } });
  }
  function update(i: number, values: Partial<Item>) {
    patch({
      items: design.items.map((item, k) =>
        k === i ? { ...item, ...values } : item,
      ),
    });
  }
  const shortcut = useEffectEvent((event: KeyboardEvent) => {
    if (
      event.defaultPrevented ||
      event.isComposing ||
      event.altKey ||
      document.querySelector("dialog[open]")
    )
      return;
    if (
      event.target instanceof Element &&
      event.target.closest(
        "input,textarea,select,[contenteditable],[role=menu],[role=listbox]",
      )
    )
      return;
    if (event.ctrlKey || event.metaKey) {
      const key = event.key.toLowerCase();
      if (key !== "z" && key !== "y") return;
      event.preventDefault();
      travel(key === "z" && !event.shiftKey);
    } else if (
      focused >= 0 &&
      (event.key === "Delete" || event.key === "Backspace")
    ) {
      event.preventDefault();
      update(focused, { visible: false });
      select(-1);
    }
  });
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => shortcut(event);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
  const edit = { design, selection: focused, select, patch, update };
  const box = boxes[focused];
  const resize = (width: number, height: number) =>
    change({ ...current, sheet: { ...sheet, width, height } });
  const canSave = valid && !error && design.items.some((item) => item.visible);
  return (
    <>
      <div className="labelHeading">
        <Button
          appearance="subtle"
          icon={<ArrowLeft20Regular />}
          onClick={back}
        >
          {t("Zurück", "Back")}
        </Button>
        <h1>
          {initial.name
            ? t("Design bearbeiten", "Edit design")
            : t("Neues Design", "New design")}
        </h1>
        <div className="labelHistory">
          <Button
            appearance="subtle"
            title={t("Rückgängig · Strg/⌘+Z", "Undo · Ctrl/⌘+Z")}
            aria-keyshortcuts="Control+z Meta+z"
            aria-label={t("Rückgängig", "Undo")}
            icon={<ArrowUndo20Regular />}
            disabled={!past.length}
            onClick={() => travel(true)}
          />
          <Button
            appearance="subtle"
            title={t("Wiederholen · Strg+Y / ⇧⌘+Z", "Redo · Ctrl+Y / ⇧⌘+Z")}
            aria-keyshortcuts="Control+y Control+Shift+z Meta+Shift+z"
            aria-label={t("Wiederholen", "Redo")}
            icon={<ArrowRedo20Regular />}
            disabled={!future.length}
            onClick={() => travel(false)}
          />
        </div>
        <Button
          icon={<Save20Regular />}
          appearance="primary"
          disabled={!canSave}
          onClick={() => save({ ...current, name: name.trim() })}
        >
          {t("Design speichern", "Save design")}
        </Button>
      </div>
      {compare && entry && (
        <Modal
          className="confirm compareLabels"
          label={t("Größen vergleichen", "Compare sizes")}
          close={() => showComparison(false)}
        >
          <h2>{t("Größen vergleichen", "Compare sizes")}</h2>
          <p>
            {entry.mineral} · {entry.code}
          </p>
          <div className="sizePreviews">
            {boxSizes.map(([width, height]) => {
              const sized = { ...sheet, width, height };
              const output = drawLabel(
                { ...current, sheet: sized },
                arrange(design, sized),
                entry,
                metrics.measure,
              );
              return (
                <button
                  key={width}
                  className="plain"
                  onClick={() => {
                    setCustom(false);
                    resize(width, height);
                    showComparison(false);
                  }}
                >
                  <span className="comparePaper">
                    <span
                      className="labelPaper"
                      style={{
                        width: (width / 55) * 100 + "%",
                        aspectRatio: width / height,
                        background: design.paper,
                      }}
                    >
                      <svg
                        viewBox={"0 0 " + width + " " + height}
                        aria-hidden="true"
                      >
                        <Artwork marks={output.marks} logo={design.logo} />
                      </svg>
                    </span>
                  </span>
                  <strong>
                    {width} × {height} mm
                  </strong>
                  <TinyText labels={[output]} />
                </button>
              );
            })}
          </div>
          <div className="tools">
            <Button onClick={() => showComparison(false)}>
              {t("Schließen", "Close")}
            </Button>
          </div>
        </Modal>
      )}
      {notice && (
        <div role="alert" className="labelNote">
          {notice}
        </div>
      )}
      <div className="labelBody">
        <aside className="labelPanel scroll">
          <div className="labelGroup labelBoxes">
            <label>
              {t("Designname", "Design name")}
              <input
                className="labelText"
                value={name}
                maxLength={70}
                onChange={(e) => setName(e.target.value)}
                onFocus={(e) => e.target.select()}
                aria-invalid={!!error}
              />
            </label>
            {error && <small role="alert">{error}</small>}
            <BoxSize
              sizes={sizes}
              label={t("Vorschauformat", "Preview size")}
              sheet={sheet}
              resize={(w, h) => {
                setCustom(false);
                resize(w, h);
              }}
              custom={() => setCustom(true)}
            />
            {custom && (
              <div className="labelPair">
                <Numeric
                  label={t("Breite", "Width")}
                  sheet
                  value={sheet.width}
                  change={(w) => resize(w, sheet.height)}
                />
                <Numeric
                  label={t("Höhe", "Height")}
                  sheet
                  value={sheet.height}
                  change={(h) => resize(sheet.width, h)}
                />
              </div>
            )}
            {ids && ids.length > 1 && (
              <Pager
                page={row}
                count={ids.length}
                label={t("Stufe", "Specimen")}
                go={setRow}
              />
            )}
            <Button
              appearance="subtle"
              size="small"
              icon={<TableSimple20Regular />}
              disabled={!entry}
              onClick={() => showComparison(true)}
            >
              {t("Größen vergleichen", "Compare sizes")}
            </Button>
            {label && <TinyText labels={[label]} />}
          </div>
          {design.preset === "Sammlungsdose" && <BoxControls {...edit} />}
          <DesignControls {...edit} />
        </aside>
        <div className="labelWork">
          <EditorToolbar
            {...edit}
            sheet={sheet}
            box={box}
            report={report}
            guides={guides}
            setGuides={setGuides}
          />
          {!valid ? (
            <div className="empty" role="alert">
              {t(
                "Gib gültige Maße zwischen 0 und 5.080 mm ein.",
                "Enter dimensions greater than 0 and no larger than 5,080 mm.",
              )}
            </div>
          ) : loadError || (data && !entry) ? (
            <div role="alert" className="empty">
              {loadError ||
                t(
                  "Die Stufe wurde entfernt.",
                  "The specimen has been removed.",
                )}
            </div>
          ) : label && entry ? (
            <Canvas
              template={current}
              boxes={boxes}
              rows={[entry]}
              labels={[label]}
              measure={metrics.measure}
              selection={focused}
              select={select}
              guides={guides}
              move={(i, b) => update(i, { box: b })}
            />
          ) : (
            <Spinner
              label={t("Vorschau wird geladen …", "Loading preview …")}
            />
          )}
          {/* Beim ersten Ziehen darf sich das Etikett nicht unter dem Zeiger verschieben. */}
          {!box && <div className="labelPositionSpace" />}
          {box && (
            <Position
              key={focused}
              sheet={sheet}
              box={box}
              move={(next) => update(focused, { box: next })}
            />
          )}
        </div>
      </div>
    </>
  );
}
