import { t } from "../i18n.ts";
import { number } from "../api";
import { mm } from "./Controls";
import { cutMarks, rulerMarks } from "./cuts";
import {
  useId,
  useRef,
  useState,
  type ReactNode,
  type PointerEvent,
} from "react";
import {
  alignField,
  corners,
  nudge,
  type Corner,
  type Alignment,
  type Guides,
} from "./alignment";
import { DraftGuides, FieldGuides } from "./Guides";
import { customTitle, type LabelFields } from "./customText";
import {
  drawLabel,
  fields,
  type Box,
  type Design,
  type Mark,
  type Measure,
  type Specimen,
  type Template,
} from "./design";
import type { SheetLayout } from "./sheet";

type Size = Pick<Template["sheet"], "width" | "height">;

function Background({
  design,
  size,
  symbols,
}: {
  design: Design;
  size: Size;
  symbols?: string;
}) {
  const bg = design.background;
  if (!bg?.opacity) return null;
  const props = {
    width: size.width,
    height: size.height,
    opacity: bg.opacity,
    pointerEvents: "none",
  };
  return symbols ? (
    <use {...props} href={"#" + symbols + "-background"} />
  ) : (
    <image
      {...props}
      href={bg.image}
      preserveAspectRatio={
        bg.fit === "cover" ? "xMidYMid slice" : "xMidYMid meet"
      }
      overflow="hidden"
    />
  );
}

// Den Bildinhalt je Bogen nur einmal in den DOM schreiben. Die Symbole
// bekommen für jede Dose einen eigenen Ausschnitt in den jeweiligen Maßen.
function SheetImages({ design, id }: { design: Design; id: string }) {
  const bg = design.background;
  if (!bg && !design.logo) return null;
  return (
    <defs>
      {bg && bg.opacity > 0 && (
        <symbol id={id + "-background"} overflow="hidden">
          <image
            href={bg.image}
            width="100%"
            height="100%"
            preserveAspectRatio={
              bg.fit === "cover" ? "xMidYMid slice" : "xMidYMid meet"
            }
          />
        </symbol>
      )}
      {design.logo && (
        <symbol id={id + "-logo"}>
          <image href={design.logo} width="100%" height="100%" />
        </symbol>
      )}
    </defs>
  );
}

export function Artwork({
  marks,
  design,
  size,
  symbols,
  children,
}: {
  marks: Mark[];
  design?: Design;
  size?: Size;
  symbols?: string;
  children?: ReactNode;
}) {
  return (
    <>
      {design && size && (
        <Background design={design} size={size} symbols={symbols} />
      )}
      {children}
      {marks.map((mark, i) => {
        if (mark.kind === "text")
          return (
            <text
              key={i}
              x={mark.x}
              y={mark.y}
              fill={mark.color}
              fontFamily={"Label" + mark.face}
              fontSize={mark.size}
            >
              {mark.text}
            </text>
          );
        if (mark.kind === "photo")
          return (
            <image
              key={i}
              href={mark.source}
              x={mark.box.x}
              y={mark.box.y}
              width={mark.box.w}
              height={mark.box.h}
              preserveAspectRatio={
                mark.fit === "cover" ? "xMidYMid slice" : "xMidYMid meet"
              }
              overflow="hidden"
            />
          );
        if (mark.kind === "logo") {
          const props = {
            x: mark.box.x,
            y: mark.box.y,
            width: mark.box.w,
            height: mark.box.h,
            opacity: design?.logoOpacity,
          };
          return symbols ? (
            <use key={i} href={"#" + symbols + "-logo"} {...props} />
          ) : (
            <image key={i} href={design?.logo} {...props} />
          );
        }
        return (
          <path
            key={i}
            d={mark.d}
            transform={`translate(${mark.x} ${mark.y}) scale(${mark.scale})`}
            fill={mark.stroke ? "none" : mark.color}
            stroke={mark.stroke ? mark.color : undefined}
            strokeWidth={mark.stroke}
          />
        );
      })}
    </>
  );
}

export function LabelProof({
  size,
  design,
  drawing,
  label,
}: {
  size: Size;
  design: Template["design"];
  drawing: ReturnType<typeof drawLabel>;
  label?: string;
}) {
  const { width, height } = size;
  return (
    <div
      className="labelPaper"
      style={{
        width: `min(100cqw, ${(100 * width) / height}cqh, 900px)`,
        aspectRatio: width / height,
        background: design.paper,
      }}
    >
      <svg
        viewBox={`0 0 ${width} ${height}`}
        role={label ? "img" : undefined}
        aria-label={label}
        aria-hidden={!label}
      >
        <Artwork marks={drawing.marks} design={design} size={size} />
      </svg>
    </div>
  );
}

type PreviewProps = {
  template: Template;
  boxes: Box[];
  rows: Specimen[];
  labels: ReturnType<typeof drawLabel>[];
  measure: Measure;
};

type Drag = {
  index: number;
  startX: number;
  startY: number;
  resizing: false | Corner;
  box: Box;
};

function Ruler({
  length,
  vertical = false,
}: {
  length: number;
  vertical?: boolean;
}) {
  // Fünf Teilstriche je Hauptabstand. Auch für große Sonderformate
  // bleibt die Zahl der Markierungen unabhängig von der Millimeterzahl.
  const step =
    [1, 2, 5, 10, 20, 50, 100, 200, 500, 1000].find((n) => length / n <= 9) ??
    1000;
  const count = Math.floor((length * 5) / step);
  return (
    <div
      aria-hidden="true"
      className={vertical ? "mmRuler vertical" : "mmRuler"}
    >
      {Array.from({ length: count + 1 }, (_, i) => (
        <span
          key={i}
          style={{
            [vertical ? "top" : "left"]: (20 * i * step) / length + "%",
          }}
          data-mark={i % 5 === 0 || undefined}
        >
          {i % 5 === 0 && <span>{(i * step) / 5}</span>}
        </span>
      ))}
    </div>
  );
}

export function Canvas({
  fields: definitions,
  template,
  boxes,
  rows,
  labels,
  measure,
  guides,
  selection,
  select,
  move,
}: PreviewProps & {
  fields: LabelFields;
  guides: Guides;
  selection: number;
  select: (index: number) => void;
  move: (index: number, box: Box) => void;
}) {
  const paper = useRef<HTMLDivElement>(null);
  const drag = useRef<Drag | null>(null);
  const [preview, setPreview] = useState<{ index: number } & Alignment>();
  const {
    design,
    sheet: { width, height },
  } = template;
  const positions = preview
    ? boxes.map((box, i) => (i === preview.index ? preview.box : box))
    : boxes;
  const { marks, empty, qrProblem, photoProblem } = preview
    ? drawLabel(template, positions, rows[0], measure)
    : labels[0];
  function offset(e: PointerEvent<HTMLButtonElement>, current: Drag) {
    return alignField({
      box: current.box,
      resizing: current.resizing,
      dx: e.clientX - current.startX,
      dy: e.clientY - current.startY,
      bounds: paper.current!.getBoundingClientRect(),
      sheet: template.sheet,
      others: boxes.filter(
        (_, i) => i !== current.index && design.items[i].visible,
      ),
      guides,
      alt: e.altKey,
    });
  }
  function stop() {
    drag.current = null;
    setPreview(undefined);
  }
  return (
    <div className="labelStage">
      <div
        className="labelPaper"
        ref={paper}
        style={{
          width: `min(100cqw, ${(100 * width) / height}cqh, 900px)`,
          aspectRatio: width / height,
          background: design.paper,
        }}
      >
        <Ruler length={width} />
        <Ruler length={height} vertical />
        <svg
          viewBox={`0 0 ${width} ${height}`}
          aria-label={t("Etikett", "Label")}
          role="img"
          onPointerDown={() => select(-1)}
        >
          <Artwork marks={marks} design={design} size={template.sheet}>
            <DraftGuides
              width={width}
              height={height}
              grid={guides.grid}
              axes={guides.axes && selection >= 0}
            />
          </Artwork>
          {preview && (
            <FieldGuides width={width} height={height} {...preview} />
          )}
        </svg>
        {empty && (
          <span className="labelEmpty">
            {qrProblem ||
              photoProblem ||
              (design.items.some(
                (i) => i.visible && (i.custom || i.field === "photo"),
              )
                ? t(
                    "Für diese Stufe fehlen die gewählten Angaben.",
                    "This specimen has no values for the selected fields.",
                  )
                : t(
                    "Wähle ein Feld oder füge ein Bild hinzu.",
                    "Select a field or add an image.",
                  ))}
          </span>
        )}
        {design.items.map(({ field, visible, custom }, i) => {
          if (!visible) return null;
          const title = custom
            ? customTitle(custom, definitions)
            : fields[field]();
          const { x, y, w, h } = positions[i];
          return (
            <button
              key={i}
              type="button"
              className="labelHit"
              aria-label={t(`${title} bearbeiten`, `Edit ${title}`)}
              aria-pressed={i === selection}
              title={t(`${title} verschieben`, `Move ${title}`)}
              style={{
                left: x + "%",
                top: y + "%",
                width: w + "%",
                height: h + "%",
              }}
              onClick={() => select(i)}
              onPointerDown={(e) => {
                if (e.button !== 0) return;
                e.currentTarget.setPointerCapture(e.pointerId);
                select(i);
                drag.current = {
                  index: i,
                  startX: e.clientX,
                  startY: e.clientY,
                  box: positions[i],
                  resizing:
                    ((e.target as HTMLElement).dataset.corner as Corner) ||
                    false,
                };
              }}
              onPointerMove={(e) => {
                const current = drag.current;
                if (current && current.index === i)
                  setPreview({ index: i, ...offset(e, current) });
              }}
              onPointerCancel={stop}
              onLostPointerCapture={stop}
              onPointerUp={(e) => {
                const current = drag.current;
                if (current && current.index === i) {
                  const next = offset(e, current).box;
                  const before = current.box;
                  // Am Ausgangspunkt eingerastet bleibt die automatische Position erhalten.
                  if (
                    next.x !== before.x ||
                    next.y !== before.y ||
                    next.w !== before.w ||
                    next.h !== before.h
                  )
                    move(i, next);
                }
                stop();
              }}
              onKeyDown={(e) => {
                if (e.altKey || e.ctrlKey || e.metaKey) return;
                const dx =
                  e.key === "ArrowLeft" ? -1 : e.key === "ArrowRight" ? 1 : 0;
                const dy =
                  e.key === "ArrowUp" ? -1 : e.key === "ArrowDown" ? 1 : 0;
                if (!dx && !dy) return;
                e.preventDefault();
                select(i);
                move(
                  i,
                  nudge({ x, y, w, h }, template.sheet, dx, dy, e.shiftKey),
                );
              }}
            >
              {i === selection &&
                corners.map((corner) => (
                  <span
                    key={corner}
                    data-corner={corner}
                    title={t("Größe ändern", "Resize")}
                  />
                ))}
            </button>
          );
        })}
      </div>
    </div>
  );
}

// In der Einzelansicht zeigt die kleine Übersicht den Platz auf dem
// tatsächlichen Bogen, einschließlich aller Kopien und gedrehten Etiketten.
export function SheetLocator({
  layout,
  sheet,
  index,
  active,
  show,
}: {
  layout: SheetLayout;
  sheet: Template["sheet"];
  index: number;
  active: number;
  show: () => void;
}) {
  const { width, height } = layout;
  const label = t(
    `Blatt ${number(index + 1)} anzeigen`,
    `Show sheet ${number(index + 1)}`,
  );
  return (
    <button
      type="button"
      className="plain liveDesign sheetLocator"
      onClick={show}
      aria-label={label}
      title={label}
    >
      <div
        className="labelPaper"
        style={{
          width: `min(100cqw,${(100 * width) / height}cqh)`,
          aspectRatio: width / height,
        }}
      >
        <svg viewBox={`0 0 ${width} ${height}`} aria-hidden="true">
          {layout.page(index).map((slot, i) => {
            const w = slot.width ?? sheet.width;
            const h = slot.height ?? sheet.height;
            return (
              <rect
                key={i}
                x={slot.x}
                y={slot.y}
                width={slot.rotated ? h : w}
                height={slot.rotated ? w : h}
                data-current={slot.index === active || undefined}
              />
            );
          })}
        </svg>
      </div>
      <span>
        {t("Blatt", "Sheet")} {number(index + 1)} {t("von", "of")}{" "}
        {number(layout.pages)}
      </span>
    </button>
  );
}

export function PrintPreview({
  template,
  labels,
  index,
  layout,
  start,
  first,
  active,
  focus,
  inspect,
}: Pick<PreviewProps, "template" | "labels"> & {
  layout: SheetLayout;
  index: number;
  first: number;
  active: number;
  focus: (index: number) => void;
  inspect: (index: number) => void;
  start: (slot: number) => void;
}) {
  const { sheet, design } = template;
  const { width, height } = layout;
  const symbols = useId();
  const slots = layout.page(index);
  const cuts = template.marks ? cutMarks(sheet, layout, index) : [];
  const pickStart = !layout.optimized && index === 0;
  return (
    <div className="labelStage">
      <div
        className="labelPaper"
        style={{
          width: `min(100cqw, ${(100 * width) / height}cqh)`,
          aspectRatio: width / height,
        }}
      >
        <svg
          viewBox={`0 0 ${width} ${height}`}
          aria-label={
            t("Vorschau von Blatt ", "Preview of sheet ") + number(index + 1)
          }
          role="img"
          className={pickStart ? "labelPick" : undefined}
          onPointerUp={(e) => {
            if (!pickStart || e.button !== 0) return;
            const rect = e.currentTarget.getBoundingClientRect();
            const x =
              ((e.clientX - rect.left) * width) / rect.width - sheet.left;
            const y =
              ((e.clientY - rect.top) * height) / rect.height - sheet.top;
            const stepX = sheet.width + sheet.gapX,
              stepY = sheet.height + sheet.gapY;
            if (
              x < 0 ||
              y < 0 ||
              x >= layout.columns * stepX ||
              y >= layout.rows * stepY ||
              x % stepX > sheet.width ||
              y % stepY > sheet.height
            )
              return;
            start(
              Math.floor(y / stepY) * layout.columns +
                Math.floor(x / stepX) +
                1,
            );
          }}
        >
          {pickStart && (
            <title>
              {t(
                "Auf ein Kästchen klicken, um dort mit dem Druck zu beginnen",
                "Click a slot to start printing there",
              )}
            </title>
          )}
          <SheetImages design={design} id={symbols} />
          {slots.map((slot, i) => {
            const label = labels[slot.index - first];
            const w = slot.width ?? sheet.width;
            const h = slot.height ?? sheet.height;
            return (
              <g
                key={i}
                transform={
                  `translate(${slot.x} ${slot.y})` +
                  (slot.rotated ? ` translate(${h} 0) rotate(90)` : "")
                }
              >
                <rect width={w} height={h} fill={design.paper} />
                <Artwork
                  marks={label.marks}
                  design={design}
                  size={{ width: w, height: h }}
                  symbols={symbols}
                />
                {layout.optimized && (
                  <rect
                    width={w}
                    height={h}
                    className={
                      "labelTarget" + (slot.index === active ? " selected" : "")
                    }
                    onClick={() => focus(slot.index)}
                    onDoubleClick={() => inspect(slot.index)}
                  >
                    <title>
                      {t("Stufe", "Specimen")} {number(slot.index + 1)} ·{" "}
                      {mm(w)} × {mm(h)} mm
                      {t(
                        " · Doppelklick für Einzelansicht",
                        " · Double-click for single label",
                      )}
                    </title>
                  </rect>
                )}
              </g>
            );
          })}
          <g pointerEvents="none">
            <Artwork marks={cuts} />
            {template.ruler && <Artwork marks={rulerMarks(sheet, layout)} />}
          </g>
          {pickStart &&
            Array.from({ length: layout.capacity }, (_, i) => (
              <rect
                key={i}
                className="labelGuide"
                x={
                  sheet.left + (i % layout.columns) * (sheet.width + sheet.gapX)
                }
                y={
                  sheet.top +
                  Math.floor(i / layout.columns) * (sheet.height + sheet.gapY)
                }
                width={sheet.width}
                height={sheet.height}
                fill={i < sheet.start - 1 ? "#edf0f3" : "transparent"}
              />
            ))}
        </svg>
      </div>
    </div>
  );
}
