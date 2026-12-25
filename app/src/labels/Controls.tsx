import { useState } from "react";
import {
  Button,
  Checkbox,
  Popover,
  PopoverSurface,
  PopoverTrigger,
} from "@fluentui/react-components";
import {
  Add20Regular,
  Edit20Regular,
  ArrowReset20Regular,
  Delete20Regular,
  TextAlignLeft20Regular,
  TextAlignRight20Regular,
  TextAlignCenter20Regular,
  TextBold20Regular,
} from "@fluentui/react-icons";
import {
  boundBox,
  fields,
  fonts,
  isText,
  physical,
  scale,
  textItem,
  type Box,
  type Design,
  type Item,
  type Template,
} from "./design";
import { boxSizes, paperFormats, type Sheet } from "./sheet";
import { readLogo } from "./logo";

export const mm = (n: number) =>
  n.toLocaleString("de-DE", { maximumFractionDigits: 3, useGrouping: false });

export function Numeric({
  label,
  value,
  change,
  unit = "mm",
  sheet = false,
}: {
  label: string;
  value: number;
  change: (n: number) => void;
  unit?: string;
  sheet?: boolean;
}) {
  const [draft, setDraft] = useState<string>();
  const invalid = draft !== undefined && !/^\d+([,.]\d*)?$/.test(draft);
  return (
    <label
      className="labelNumber"
      title={
        unit === "pt"
          ? "Maximale Schriftgröße. Langer Text wird automatisch eingepasst."
          : undefined
      }
    >
      {label}
      <span>
        <input
          inputMode="decimal"
          aria-label={label}
          aria-invalid={invalid}
          value={
            draft ??
            (Number.isFinite(value)
              ? unit === "pt"
                ? value.toLocaleString("de-DE", {
                    maximumFractionDigits: 1,
                    useGrouping: false,
                  })
                : mm(value)
              : "")
          }
          onFocus={(e) => e.target.select()}
          onChange={(e) => {
            const text = e.currentTarget.value;
            setDraft(text);
            const n = /^\d+([,.]\d*)?$/.test(text)
              ? Number(text.replace(",", "."))
              : NaN;
            if (sheet || Number.isFinite(n)) change(n);
          }}
          onBlur={() => setDraft(undefined)}
        />
        {unit}
      </span>
    </label>
  );
}

export function PaperControls({
  template,
  change,
  manual,
}: {
  manual: boolean;
  template: Template;
  change: (patch: Partial<Template>) => void;
}) {
  const { sheet: s, marks } = template;
  const patch = (values: Partial<Sheet>) =>
    change({ sheet: { ...s, ...values } });
  const size = (
    key: Exclude<keyof Sheet, "landscape" | "format">,
    label: string,
    unit?: string,
  ) => (
    <Numeric
      label={label}
      sheet
      value={s[key]}
      change={(n) => patch({ [key]: n })}
      unit={unit}
    />
  );
  return (
    <>
      <div className="labelGroup">
        <h2>Papier</h2>
        <div className="labelPair">
          <label>
            Format
            <select
              value={s.format}
              onChange={(e) =>
                patch({ format: e.target.value as Sheet["format"] })
              }
            >
              {Object.keys(paperFormats).map((f) => (
                <option key={f} value={f}>
                  DIN {f}
                </option>
              ))}
              <option value="custom">Eigenes</option>
            </select>
          </label>
          {manual && (
            <label>
              Ausrichtung
              <select
                value={s.landscape ? "horizontal" : "vertical"}
                onChange={(e) =>
                  patch({ landscape: e.target.value === "horizontal" })
                }
              >
                <option value="vertical">Hochformat</option>
                <option value="horizontal">Querformat</option>
              </select>
            </label>
          )}
          {s.format === "custom" && (
            <>
              {size(
                s.landscape ? "customHeight" : "customWidth",
                "Blattbreite",
              )}
              {size(s.landscape ? "customWidth" : "customHeight", "Blatthöhe")}
            </>
          )}
        </div>
      </div>
      {manual && (
        <div className="labelGroup">
          <h2>Etiketten</h2>
          <BoxSize
            sheet={s}
            resize={(width, height) => patch({ width, height, start: 1 })}
          />
          <div className="labelPair">
            {size("width", "Breite")}
            {size("height", "Höhe")}
            {size("gapX", "Spaltenabstand")}
            {size("gapY", "Zeilenabstand")}
          </div>
        </div>
      )}
      {!manual && (
        <div className="labelGroup">
          <h2>Etikettenabstand</h2>
          <div className="labelPair">
            {size("gapX", "Spaltenabstand")}
            {size("gapY", "Zeilenabstand")}
          </div>
          <small>Bei 0 mm genügt ein Schnitt zwischen zwei Etiketten.</small>
        </div>
      )}
      <div className="labelGroup">
        <h2>Blattränder</h2>
        <div className="labelPair">
          {size("left", "Links")}
          {size("right", "Rechts")}
          {size("top", "Oben")}
          {size("bottom", "Unten")}
        </div>
      </div>
      <div className="labelGroup">
        <h2>Druck</h2>
        <div className="labelPair">
          {manual && size("start", "Startposition", "")}
          {size("copies", "Kopien je Stufe", "")}
        </div>
        <Checkbox
          label="Schnittmarken"
          checked={marks}
          onChange={() => change({ marks: !marks })}
        />
        {manual && (
          <small>
            Bei angebrochenen Bögen kannst du den ersten freien Platz auf Blatt
            1 anklicken.
          </small>
        )}
      </div>
    </>
  );
}

function Color({
  label,
  value,
  change,
}: {
  label: string;
  value: string;
  change: (color: string) => void;
}) {
  return (
    <label className="labelColor" title={label}>
      {label}
      <input
        type="color"
        aria-label={label}
        value={value}
        onChange={(e) => change(e.target.value)}
      />
    </label>
  );
}

export type EditProps = {
  design: Design;
  patch: (patch: Partial<Design>) => void;
  update: (index: number, patch: Partial<Item>) => void;
  selection: number;
  select: (index: number) => void;
};

export function BoxSize({
  sheet,
  resize,
  custom,
  label = "Dosenformat",
}: {
  label?: string;
  sheet: Sheet;
  resize: (width: number, height: number) => void;
  custom?: () => void;
}) {
  const size = boxSizes.findIndex(
    ([w, h]) => sheet.width === w && sheet.height === h,
  );
  return (
    <label className="labelSize">
      {label}
      <select
        value={size}
        onChange={(e) => {
          const choice = boxSizes[Number(e.target.value)];
          if (choice) resize(choice[0], choice[1]);
          else custom?.();
        }}
      >
        {size === -1 && (
          <option value="-1" disabled>
            {mm(sheet.width)} × {mm(sheet.height)} mm · Eigenes
          </option>
        )}
        {boxSizes.map(([width, height], i) => (
          <option key={i} value={i}>
            {width} × {height} mm
          </option>
        ))}
        {custom && <option value="custom">Andere Maße …</option>}
      </select>
    </label>
  );
}
export function BoxControls({ design, update }: EditProps) {
  return (
    <div className="labelGroup labelBoxes">
      {(["provenance", "caption"] as const).map((field) => {
        const index = design.items.findIndex((i) => i.field === field);
        const item = design.items[index];
        return (
          item?.visible && (
            <label key={field}>
              {field === "caption" ? "Fußzeile" : "Vorbesitz"}
              <input
                className="labelText"
                maxLength={500}
                value={item.text}
                placeholder={
                  field === "provenance"
                    ? "z. B. ex. coll. …"
                    : "Sammlung ✦ Ort"
                }
                onChange={(e) => update(index, { text: e.target.value })}
              />
            </label>
          )
        );
      })}
    </div>
  );
}

export function DesignControls({
  design,
  patch,
  selection,
  select,
  update,
}: EditProps) {
  const { items } = design;
  return (
    <>
      <div className="labelGroup labelFrame">
        <label>
          Rahmen
          <select
            value={design.frame}
            onChange={(e) =>
              patch({ frame: e.target.value as Design["frame"] })
            }
          >
            <option value="none">Ohne</option>
            <option value="single">Einfach</option>
            <option value="double">Doppelt</option>
          </select>
        </label>
        <Color
          label="Linie"
          value={design.ink}
          change={(ink) => patch({ ink })}
        />
        <Color
          label="Papier"
          value={design.paper}
          change={(paper) => patch({ paper })}
        />
      </div>
      <div className="labelGroup labelFields">
        <div className="tools">
          <h2>Felder</h2>
          <Button
            size="small"
            appearance="subtle"
            icon={<Add20Regular />}
            onClick={() => {
              patch({ items: [...items, textItem()] });
              select(items.length);
            }}
          >
            Freitext
          </Button>
        </div>
        {items.map(({ visible, field, text }, i) => {
          const title =
            field === "text"
              ? text || fields[field]
              : field === "companions"
                ? "Paragenese separat"
                : fields[field];
          function toggle(on: boolean) {
            update(i, { visible: on });
            if (on) select(i);
            else if (selection === i) select(-1);
          }
          return (
            <div
              key={i}
              className={"labelField" + (selection === i ? " selected" : "")}
            >
              <Checkbox
                checked={visible}
                aria-label={title + " anzeigen"}
                onChange={() => toggle(!visible)}
              />
              <button
                type="button"
                className="plain"
                aria-pressed={i === selection}
                onClick={() => (visible ? select(i) : toggle(true))}
              >
                {title}
              </button>
              {field === "text" && (
                <Button
                  appearance="subtle"
                  size="small"
                  icon={<Delete20Regular />}
                  aria-label={title + " entfernen"}
                  onClick={() => {
                    patch({ items: items.filter((_, k) => k !== i) });
                    select(-1);
                  }}
                />
              )}
            </div>
          );
        })}
      </div>
    </>
  );
}

const aligns = [
  ["left", "Linksbündig", TextAlignLeft20Regular],
  ["center", "Zentriert", TextAlignCenter20Regular],
  ["right", "Rechtsbündig", TextAlignRight20Regular],
] as const;

export function FieldTools({
  design,
  patch,
  selection,
  update,
  sheet,
  report,
  compact,
}: EditProps & {
  compact: boolean;
  sheet: Sheet;
  report: (message: string) => void;
}) {
  const item = design.items[selection];
  if (!item?.visible)
    return (
      <span className="labelHint">
        Wähle ein Feld, um es zu verschieben oder zu formatieren.
      </span>
    );
  const edit = (values: Partial<Item>) => update(selection, values);
  const { field } = item;
  const separate = design.items.some(
    (i) => i.visible && i.field === "companions",
  );
  const settings = ["mineral", "text", "caption", "provenance"].includes(
    field,
  ) && (
    <>
      {field === "mineral" && (
        <Checkbox
          label="Mit Paragenese"
          checked={!!item.withCompanions && !separate}
          onChange={(_, data) => {
            patch({
              items: design.items.map((entry) => {
                if (entry === item)
                  return { ...entry, withCompanions: !!data.checked };
                if (entry.field === "companions")
                  return { ...entry, visible: false };
                return entry;
              }),
            });
          }}
        />
      )}
      {(field === "text" || field === "caption" || field === "provenance") && (
        <input
          className="labelText"
          aria-label="Inhalt"
          placeholder={field === "provenance" ? "z. B. ex. coll. …" : undefined}
          title={
            field === "provenance"
              ? "Freitext für diese Vorlage"
              : field === "caption"
                ? "Mit ✦ kannst du Sammlung und Ort trennen."
                : undefined
          }
          maxLength={500}
          value={item.text}
          onChange={(e) => edit({ text: e.target.value })}
        />
      )}
    </>
  );
  return (
    <>
      <strong>{fields[field]}</strong>
      {settings && compact ? (
        <Popover positioning="below-start">
          <PopoverTrigger disableButtonEnhancement>
            <Button
              size="small"
              appearance="subtle"
              title={fields[field] + " bearbeiten"}
              aria-label="Feldinhalt bearbeiten"
              icon={<Edit20Regular />}
            />
          </PopoverTrigger>
          <PopoverSurface>
            <h2>{fields[field]}</h2>
            {settings}
          </PopoverSurface>
        </Popover>
      ) : (
        settings
      )}
      {isText(field) && (
        <div className="labelFont">
          <select
            aria-label="Schriftart"
            value={item.font}
            onChange={(e) => edit({ font: e.target.value as Item["font"] })}
          >
            {Object.entries(fonts).map(([id, font]) => (
              <option key={id} value={id}>
                {font}
              </option>
            ))}
          </select>
          <Numeric
            label="Schriftgröße"
            unit="pt"
            value={item.size * scale(sheet, design)}
            change={(size) => {
              if (size > 0 && size <= 1000)
                edit({ size: size / scale(sheet, design) });
            }}
          />
          <Button
            size="small"
            icon={<TextBold20Regular />}
            appearance={item.bold ? "primary" : "subtle"}
            title="Fett"
            aria-label="Fett"
            aria-pressed={item.bold}
            onClick={() => edit({ bold: !item.bold })}
          />
          {aligns.map(([align, name, Icon]) => (
            <Button
              key={align}
              icon={<Icon />}
              title={name}
              aria-label={name}
              aria-pressed={item.align === align}
              size="small"
              appearance={item.align === align ? "primary" : "subtle"}
              onClick={() => edit({ align })}
            />
          ))}
        </div>
      )}
      {field === "logo" && (
        <>
          <label className="labelUpload">
            Eigenes SVG laden …
            <input
              type="file"
              accept=".svg,image/svg+xml"
              aria-label="SVG-Logo laden"
              onChange={async (e) => {
                const file = e.target.files?.[0];
                e.target.value = "";
                if (!file) return;
                try {
                  patch({ logo: await readLogo(file) });
                } catch (error) {
                  report(
                    error instanceof Error ? error.message : String(error),
                  );
                }
              }}
            />
          </label>
          {design.logo && (
            <Button
              appearance="subtle"
              onClick={() => patch({ logo: undefined })}
            >
              Kristall verwenden
            </Button>
          )}
        </>
      )}
      {field === "qr" && (
        <span className="labelHint">Enthält die Stufennummer.</span>
      )}
      {field !== "qr" && !(field === "logo" && design.logo) && (
        <Color
          label="Farbe"
          value={item.color}
          change={(color) => edit({ color })}
        />
      )}
    </>
  );
}

export function Position({
  sheet,
  box,
  move,
}: {
  sheet: Sheet;
  box: Box;
  move: (box?: Box) => void;
}) {
  const b = physical(box, sheet);
  return (
    <div className="labelPosition">
      {(["x", "y", "w", "h"] as const).map((key, i) => (
        <Numeric
          key={key}
          label={["X", "Y", "Breite", "Höhe"][i]}
          value={b[key]}
          change={(n) => {
            const value =
              (n * 100) /
              (key === "x" || key === "w" ? sheet.width : sheet.height);
            move(
              boundBox({
                ...box,
                [key]:
                  key === "w"
                    ? Math.min(value, 100 - box.x)
                    : key === "h"
                      ? Math.min(value, 100 - box.y)
                      : value,
              }),
            );
          }}
        />
      ))}
      <Button
        size="small"
        appearance="subtle"
        title="Position und Größe automatisch bestimmen"
        aria-label="Position und Größe zurücksetzen"
        icon={<ArrowReset20Regular />}
        onClick={() => move()}
      />
    </div>
  );
}
