import { t } from "../i18n.ts";
import type { MineralEdits } from "../mineralEdits";
import { useEffect, useEffectEvent, useState } from "react";
import { Button, Spinner } from "@fluentui/react-components";
import {
  ArrowLeft20Regular,
  ArrowRedo20Regular,
  ArrowUndo20Regular,
  Save20Regular,
  Edit20Regular,
  Dismiss16Regular,
} from "@fluentui/react-icons";
import { useLabelRows } from "./output";
import { missingFields, usedFields, type LabelFields } from "./customText";
import { EditorToolbar } from "./EditorToolbar";
import { Canvas, Artwork, LabelProof } from "./Artwork";
import { boxSizes } from "./sheet";
import { printPreferences } from "./order";
import { FieldList, Inspector } from "./EditorPanels";
import { CustomSize } from "./SizeDialog";
import "./editor.css";
import {
  arrange,
  drawLabel,
  qrLinkIssue,
  usesPhoto,
  type Item,
  type Design,
} from "./design";
import { readLogo, type imageLimits } from "./logo";
import { type Metrics } from "./fonts";
import { localSpecimen } from "./specimen";
import { localSample } from "./sample";
import {
  designName,
  nameError,
  unusedName,
  type Draft,
  type Saved,
} from "./templates";
import { Modal, Pager, TinyText } from "./UI";
import type { Guides } from "./alignment";

export default function LabelEditor({
  fields,
  mineralEdits,
  initial,
  initialRow,
  templates,
  ids,
  metrics,
  save,
  back,
  mark,
}: {
  fields: LabelFields;
  mineralEdits: MineralEdits;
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
    gesture: undefined as symbol | undefined,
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
  const [selection, setSelection] = useState(-1);
  const [preview, setPreview] = useState(false);
  const [properties, showProperties] = useState(false);
  function select(index: number) {
    setSelection(index);
    showProperties(index >= 0);
    setPreview(false);
  }
  const [row, setRow] = useState(initialRow);
  const [guides, setGuides] = useState<Guides>({
    axes: true,
    grid: 0,
    snap: true,
  });
  const [custom, setCustom] = useState(false);
  const [sizes] = useState(() => printPreferences().sizes);
  const [compare, showComparison] = useState(false);
  const [loadingImage, setLoadingImage] = useState<keyof typeof imageLimits>();
  const [notice, report] = useState("");
  const changed = current !== initial || name !== startName;
  useEffect(() => {
    mark(changed);
    return () => mark(false);
  }, [changed, mark]);
  const selectedFields = usedFields([design], fields);
  const missing = missingFields(design, fields);
  const {
    data,
    error: loadError,
    photos,
  } = useLabelRows(
    ids?.length ? [ids[row]] : null,
    selectedFields,
    usesPhoto(design),
  );
  const entry = ids?.length
    ? data?.[0] &&
      localSpecimen(data[0], selectedFields, mineralEdits, photos?.[0])
    : localSample(selectedFields);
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
  function change(next: Draft, gesture?: symbol) {
    report("");
    setHistory({
      gesture,
      past:
        gesture && gesture === history.gesture
          ? past
          : [...past.slice(-49), current],
      current: next,
      future: [],
    });
  }
  function travel(backwards: boolean) {
    const target = backwards ? past.at(-1) : future[0];
    if (!target) return;
    setHistory({
      gesture: undefined,
      past: backwards ? past.slice(0, -1) : [...past, current],
      current: target,
      future: backwards ? [current, ...future] : future.slice(1),
    });
  }
  function patch(values: Partial<Design>, gesture?: symbol) {
    change({ ...current, design: { ...design, ...values } }, gesture);
  }
  function update(i: number, values: Partial<Item>) {
    patch({
      items: design.items.map((item, k) =>
        k === i ? { ...item, ...values } : item,
      ),
    });
  }
  async function loadImage(kind: keyof typeof imageLimits, file: File) {
    if (loadingImage) return;
    setLoadingImage(kind);
    report("");
    try {
      const image = await readLogo(file, kind);
      if (kind === "logo") patch({ logo: image });
      else
        patch({
          background: {
            opacity: 0.25,
            fit: "cover",
            ...design.background,
            image,
          },
        });
    } catch (reason) {
      report(reason instanceof Error ? reason.message : String(reason));
    } finally {
      setLoadingImage(undefined);
    }
  }
  const qrIndex = design.items.findIndex(
    (item) => item.visible && item.field === "qr",
  );
  const invalidLink = design.qrLink !== undefined && qrLinkIssue(design.qrLink);
  const canSave =
    valid &&
    !error &&
    !loadingImage &&
    !(qrIndex >= 0 && invalidLink) &&
    (design.items.some((item) => item.visible) ||
      (design.background?.opacity ?? 0) > 0);
  const submit = () => {
    if (canSave)
      save({
        ...current,
        name: name.trim(),
        design: invalidLink ? { ...design, qrLink: undefined } : design,
      });
  };
  const shortcut = useEffectEvent((event: KeyboardEvent) => {
    if (
      loadingImage ||
      event.defaultPrevented ||
      event.isComposing ||
      event.altKey ||
      document.querySelector("dialog[open]")
    )
      return;
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "s") {
      event.preventDefault();
      submit();
      return;
    }
    if (
      event.target instanceof Element &&
      event.target.closest(
        "input,textarea,select,[contenteditable],[role=menu],[role=listbox]",
      )
    )
      return;
    if (event.key === "Escape") {
      if (preview) setPreview(false);
      else if (focused >= 0) select(-1);
      return;
    }
    if (event.ctrlKey || event.metaKey) {
      const key = event.key.toLowerCase();
      if (key !== "z" && key !== "y") return;
      event.preventDefault();
      travel(key === "z" && !event.shiftKey);
    } else if (
      !preview &&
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
  const edit = { design, selection: focused, select, patch, update, fields };
  const box = boxes[focused];
  const resize = (width: number, height: number) =>
    change({ ...current, sheet: { ...sheet, width, height } });
  return (
    <>
      <div className="labelHeading editorHeading">
        <Button
          appearance="subtle"
          icon={<ArrowLeft20Regular />}
          onClick={back}
          disabled={!!loadingImage}
          aria-label={t("Zurück", "Back")}
          title={t("Zurück", "Back")}
        >
          <span>{t("Zurück", "Back")}</span>
        </Button>
        <h1>
          <label>
            <input
              aria-label={t("Designname", "Design name")}
              value={name}
              placeholder={t("Designname", "Design name")}
              maxLength={70}
              onChange={(e) => setName(e.target.value)}
              onFocus={(e) => e.target.select()}
              aria-invalid={!!error}
            />
            <Edit20Regular />
          </label>
        </h1>
        <div className="labelHistory">
          <Button
            appearance="subtle"
            title={t("Rückgängig · Strg/⌘+Z", "Undo · Ctrl/⌘+Z")}
            aria-keyshortcuts="Control+z Meta+z"
            aria-label={t("Rückgängig", "Undo")}
            icon={<ArrowUndo20Regular />}
            disabled={!past.length || !!loadingImage}
            onClick={() => travel(true)}
          />
          <Button
            appearance="subtle"
            title={t("Wiederholen · Strg+Y / ⇧⌘+Z", "Redo · Ctrl+Y / ⇧⌘+Z")}
            aria-keyshortcuts="Control+y Control+Shift+z Meta+Shift+z"
            aria-label={t("Wiederholen", "Redo")}
            icon={<ArrowRedo20Regular />}
            disabled={!future.length || !!loadingImage}
            onClick={() => travel(false)}
          />
        </div>
        <Button
          icon={<Save20Regular />}
          appearance="primary"
          disabled={!canSave}
          onClick={submit}
          aria-keyshortcuts="Control+s Meta+s"
          title={t("Design speichern · Strg/⌘+S", "Save design · Ctrl/⌘+S")}
        >
          {t("Design speichern", "Save design")}
        </Button>
      </div>
      {error && (
        <div role="alert" className="labelNote">
          {error}
        </div>
      )}
      {custom && (
        <CustomSize
          size={sheet}
          name={t("Vorschauformat", "Preview size")}
          close={() => setCustom(false)}
          apply={({ width, height }) => {
            resize(width, height);
            setCustom(false);
          }}
        />
      )}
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
                  aria-pressed={
                    width === sheet.width && height === sheet.height
                  }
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
                        <Artwork
                          marks={output.marks}
                          design={design}
                          size={sized}
                        />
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
      {invalidLink && qrIndex >= 0 && (focused !== qrIndex || !properties) && (
        <div role="alert" className="labelNote">
          {invalidLink}
          <Button size="small" onClick={() => select(qrIndex)}>
            {t("QR-Code bearbeiten", "Edit QR code")}
          </Button>
        </div>
      )}
      {missing >= 0 && (
        <output className="labelNote">
          {t(
            "Nicht zugeordnete Felder bleiben beim Drucken leer.",
            "Unlinked fields will be blank when printed.",
          )}
          <Button size="small" onClick={() => select(missing)}>
            {t("Feld zuordnen", "Link field")}
          </Button>
        </output>
      )}
      {notice && (
        <div role="alert" className="labelNote">
          {notice}
          <Button
            size="small"
            appearance="subtle"
            icon={<Dismiss16Regular />}
            aria-label={t("Hinweis schließen", "Dismiss message")}
            onClick={() => report("")}
          />
        </div>
      )}
      <div
        className="labelBody editorBody"
        inert={!!loadingImage}
        aria-busy={!!loadingImage}
        data-properties={properties || undefined}
      >
        <div className="compactOptions">
          <div className="studioSwitch">
            <button
              type="button"
              className="plain"
              aria-pressed={!properties}
              onClick={() => showProperties(false)}
            >
              {t("Felder", "Fields")}
            </button>
            <button
              type="button"
              className="plain"
              aria-pressed={properties}
              onClick={() => showProperties(true)}
            >
              {t("Eigenschaften", "Properties")}
            </button>
          </div>
        </div>
        <FieldList
          {...edit}
          entry={entry}
          showLabel={() => {
            select(-1);
            showProperties(true);
          }}
        />
        <div className="labelWork editorWork">
          <EditorToolbar
            sheet={sheet}
            sizes={sizes}
            resize={resize}
            custom={() => setCustom(true)}
            guides={guides}
            setGuides={setGuides}
            compare={entry ? () => showComparison(true) : undefined}
            preview={preview}
            setPreview={setPreview}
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
            preview ? (
              <div className="labelStage">
                <LabelProof
                  size={sheet}
                  design={design}
                  drawing={label}
                  label={t("Druckansicht", "Print view")}
                />
              </div>
            ) : (
              <Canvas
                fields={fields}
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
            )
          ) : (
            <Spinner
              label={t("Vorschau wird geladen …", "Loading preview …")}
            />
          )}
          <div className="canvasInfo">
            <span>
              {!ids?.length
                ? t("Beispielstufe", "Sample specimen")
                : entry && (
                    <strong>
                      {entry.mineral} {entry.code}
                    </strong>
                  )}
            </span>
            {ids && ids.length > 1 && (
              <Pager
                page={row}
                count={ids.length}
                label={t("Stufe", "Specimen")}
                go={setRow}
              />
            )}
            {label && <TinyText labels={[label]} />}
          </div>
        </div>
        <Inspector
          {...edit}
          properties={properties}
          sheet={sheet}
          box={box}
          entry={entry}
          loadImage={loadImage}
          loadingImage={loadingImage}
        />
      </div>
    </>
  );
}
