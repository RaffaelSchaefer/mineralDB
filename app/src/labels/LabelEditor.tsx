import { useEffect, useState } from "react";
import { Button, Spinner } from "@fluentui/react-components";
import {
  ArrowLeft20Regular,
  ArrowRedo20Regular,
  ArrowUndo20Regular,
  Save20Regular,
} from "@fluentui/react-icons";
import { useQuery, type Row } from "../api";
import { EditorToolbar } from "./EditorToolbar";
import { Canvas } from "./Artwork";
import {
  BoxControls,
  DesignControls,
  Position,
  BoxSize,
  Numeric,
  mm,
} from "./Controls";
import { arrange, drawLabel, type Item, type Design } from "./design";
import { type Metrics } from "./fonts";
import { specimen } from "./output";
import { nameError, unusedName, type Draft, type Saved } from "./templates";
import { Pager, TinyText, sample } from "./UI";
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
          ? "Mein Design"
          : initial.design.preset + " – Kopie",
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
  const [notice, report] = useState("");
  const changed = current !== initial || name !== startName;
  useEffect(() => {
    mark(changed);
    return () => mark(false);
  }, [changed, mark]);
  const { data, error: loadError } = useQuery<Row[]>(
    "rows",
    ids?.length ? { ids: [ids[row]] } : null,
  );
  const entry = ids?.length ? data?.[0] && specimen(data[0]) : sample;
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
          Zurück
        </Button>
        <h1>{initial.name ? "Design bearbeiten" : "Neues Design"}</h1>
        <div className="labelHistory">
          <Button
            appearance="subtle"
            title="Rückgängig"
            aria-label="Rückgängig"
            icon={<ArrowUndo20Regular />}
            disabled={!past.length}
            onClick={() => travel(true)}
          />
          <Button
            appearance="subtle"
            title="Wiederholen"
            aria-label="Wiederholen"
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
          Design speichern
        </Button>
      </div>
      {notice && (
        <div role="alert" className="labelNote">
          {notice}
        </div>
      )}
      <div className="labelBody">
        <aside className="labelPanel scroll">
          <div className="labelGroup labelBoxes">
            <label>
              Designname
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
              label="Vorschauformat"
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
                  label="Breite"
                  sheet
                  value={sheet.width}
                  change={(w) => resize(w, sheet.height)}
                />
                <Numeric
                  label="Höhe"
                  sheet
                  value={sheet.height}
                  change={(h) => resize(sheet.width, h)}
                />
              </div>
            )}
          </div>
          {design.preset === "Sammlungsdose" && <BoxControls {...edit} />}
          <DesignControls {...edit} />
        </aside>
        <div className="labelWork">
          <div className="labelBar">
            <h2>{ids?.length ? "Vorschau" : "Beispielstufe"}</h2>
            {valid && (
              <span>
                {mm(sheet.width)} × {mm(sheet.height)} mm
              </span>
            )}
            {label && <TinyText labels={[label]} />}
            {ids?.length && (
              <Pager page={row} count={ids.length} label="Stufe" go={setRow} />
            )}
          </div>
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
              Gib gültige Maße zwischen 0 und 5.080 mm ein.
            </div>
          ) : loadError || (data && !entry) ? (
            <div role="alert" className="empty">
              {loadError || "Die Stufe wurde entfernt."}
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
            <Spinner label="Vorschau wird geladen …" />
          )}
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
