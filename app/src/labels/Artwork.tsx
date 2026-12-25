import { useRef, useState, type PointerEvent } from "react";
import {
  boundBox,
  cropMarks,
  drawLabel,
  fields,
  type Box,
  type Mark,
  type Measure,
  type Specimen,
  type Template,
} from "./design";
import type { SheetLayout } from "./sheet";

function Artwork({ marks, logo }: { marks: Mark[]; logo?: string }) {
  return marks.map((mark, i) => {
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
    if (mark.kind === "logo")
      return (
        <image
          key={i}
          href={logo}
          x={mark.box.x}
          y={mark.box.y}
          width={mark.box.w}
          height={mark.box.h}
        />
      );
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
  });
}

type PreviewProps = {
  template: Template;
  boxes: Box[];
  rows: Specimen[];
  labels: ReturnType<typeof drawLabel>[];
  first: number;
  index: number;
  measure: Measure;
};

type Drag = {
  index: number;
  startX: number;
  startY: number;
  resizing: boolean;
  box: Box;
};

export function Canvas({
  template,
  boxes,
  rows,
  labels,
  measure,
  selection,
  select,
  move,
}: PreviewProps & {
  selection: number;
  select: (index: number) => void;
  move: (index: number, box: Box) => void;
}) {
  const paper = useRef<HTMLDivElement>(null);
  const drag = useRef<Drag | null>(null);
  const [preview, setPreview] = useState<{ index: number; box: Box }>();
  const {
    design,
    sheet: { width, height },
  } = template;
  const positions = preview
    ? boxes.map((box, i) => (i === preview.index ? preview.box : box))
    : boxes;
  const { marks, empty } = preview
    ? drawLabel(template, positions, rows[0], measure)
    : labels[0];
  function offset(e: PointerEvent<HTMLButtonElement>, current: Drag) {
    const bounds = paper.current!.getBoundingClientRect();
    const dx = ((e.clientX - current.startX) / bounds.width) * 100;
    const dy = ((e.clientY - current.startY) / bounds.height) * 100;
    const { box } = current;
    return boundBox(
      current.resizing
        ? {
            ...box,
            w: Math.min(100 - box.x, box.w + dx),
            h: Math.min(100 - box.y, box.h + dy),
          }
        : { ...box, x: box.x + dx, y: box.y + dy },
    );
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
        <svg
          viewBox={`0 0 ${width} ${height}`}
          aria-label="Etikett"
          role="img"
          onPointerDown={() => select(-1)}
        >
          <Artwork marks={marks} logo={design.logo} />
        </svg>
        {empty && (
          <span className="labelEmpty">
            Wähle ein Feld oder füge Text hinzu.
          </span>
        )}
        {design.items.map(({ field, visible }, i) => {
          if (!visible) return null;
          const { x, y, w, h } = positions[i];
          return (
            <button
              key={i}
              type="button"
              className="labelHit"
              aria-label={fields[field] + " bearbeiten"}
              aria-pressed={i === selection}
              title={fields[field] + " verschieben"}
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
                  resizing: e.target !== e.currentTarget,
                };
              }}
              onPointerMove={(e) => {
                const current = drag.current;
                if (current && current.index === i)
                  setPreview({ index: i, box: offset(e, current) });
              }}
              onPointerCancel={stop}
              onLostPointerCapture={stop}
              onPointerUp={(e) => {
                const current = drag.current;
                if (
                  current &&
                  current.index === i &&
                  (e.clientX !== current.startX || e.clientY !== current.startY)
                )
                  move(i, offset(e, current));
                stop();
              }}
              onKeyDown={(e) => {
                const dx =
                  e.key === "ArrowLeft" ? -1 : e.key === "ArrowRight" ? 1 : 0;
                const dy =
                  e.key === "ArrowUp" ? -1 : e.key === "ArrowDown" ? 1 : 0;
                if (!dx && !dy) return;
                e.preventDefault();
                select(i);
                move(i, boundBox({ x: x + dx * 0.25, y: y + dy * 0.25, w, h }));
              }}
            >
              {i === selection && <span title="Größe ändern" />}
            </button>
          );
        })}
      </div>
    </div>
  );
}

export function PrintPreview({
  template,
  labels,
  index,
  layout,
  start,
  first,
}: PreviewProps & { layout: SheetLayout; start: (slot: number) => void }) {
  const { sheet, design } = template;
  const { width, height } = layout;
  const slots = layout.page(index);
  const cuts = template.marks ? cropMarks(sheet) : undefined;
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
          aria-label={"Vorschau von Blatt " + (index + 1)}
          role="img"
          className={index === 0 ? "labelPick" : undefined}
          onPointerUp={(e) => {
            if (index !== 0 || e.button !== 0) return;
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
          {index === 0 && (
            <title>
              Auf ein Kästchen klicken, um dort mit dem Druck zu beginnen
            </title>
          )}
          {slots.map((slot, i) => {
            const label = labels[slot.index - first];
            return (
              <g key={i} transform={`translate(${slot.x} ${slot.y})`}>
                <rect
                  width={sheet.width}
                  height={sheet.height}
                  fill={design.paper}
                />
                <Artwork marks={label.marks} logo={design.logo} />
                {cuts && <Artwork marks={[cuts]} />}
              </g>
            );
          })}
          {index === 0 &&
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
