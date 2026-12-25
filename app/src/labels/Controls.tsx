import { locale, t } from "../i18n.ts";
import { useRef, useState } from "react";
import {
  Button,
  Select,
  Checkbox,
  Menu,
  MenuTrigger,
  MenuPopover,
  MenuList,
  MenuItem,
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
  placeholders,
  maxDesignItems,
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
import { paperFormats, type Sheet } from "./sheet";
import { formats, sameSize, type Size } from "./order";
import { readLogo } from "./logo";

export const mm = (n: number) =>
  n.toLocaleString(locale(), { maximumFractionDigits: 3, useGrouping: false });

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
          ? t(
              "Maximale Schriftgröße. Langer Text wird automatisch eingepasst.",
              "Maximum font size. Long text is scaled to fit.",
            )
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
                ? value.toLocaleString(locale(), {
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
  sizes,
  canMeasure,
}: {
  sizes: Size[];
  canMeasure: boolean;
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
        <h2>{t("Papier", "Paper")}</h2>
        <div className="labelPair">
          <label>
            {t("Format", "Size")}
            <Select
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
              <option value="custom">{t("Eigenes", "Custom")}</option>
            </Select>
          </label>
          {manual && (
            <label>
              {t("Ausrichtung", "Orientation")}
              <Select
                value={s.landscape ? "horizontal" : "vertical"}
                onChange={(e) =>
                  patch({ landscape: e.target.value === "horizontal" })
                }
              >
                <option value="vertical">{t("Hochformat", "Portrait")}</option>
                <option value="horizontal">
                  {t("Querformat", "Landscape")}
                </option>
              </Select>
            </label>
          )}
          {s.format === "custom" && (
            <>
              {size(
                s.landscape ? "customHeight" : "customWidth",
                t("Blattbreite", "Sheet width"),
              )}
              {size(
                s.landscape ? "customWidth" : "customHeight",
                t("Blatthöhe", "Sheet height"),
              )}
            </>
          )}
        </div>
      </div>
      {manual && (
        <div className="labelGroup">
          <h2>{t("Etiketten", "Labels")}</h2>
          <BoxSize
            sizes={sizes}
            sheet={s}
            resize={(width, height) => patch({ width, height, start: 1 })}
          />
          <div className="labelPair">
            {size("width", t("Breite", "Width"))}
            {size("height", t("Höhe", "Height"))}
            {size("gapX", t("Spaltenabstand", "Column spacing"))}
            {size("gapY", t("Zeilenabstand", "Row spacing"))}
          </div>
        </div>
      )}
      {!manual && (
        <div className="labelGroup">
          <h2
            title={t(
              "Bei 0 mm genügt ein Schnitt zwischen zwei Etiketten.",
              "At 0 mm, a single cut separates two labels.",
            )}
          >
            {t("Etikettenabstand", "Label spacing")}
          </h2>
          <div className="labelPair">
            {size("gapX", t("Spaltenabstand", "Column spacing"))}
            {size("gapY", t("Zeilenabstand", "Row spacing"))}
          </div>
        </div>
      )}
      <div className="labelGroup">
        <h2>{t("Blattränder", "Margins")}</h2>
        <div className="labelPair">
          {size("left", t("Links", "Left"))}
          {size("right", t("Rechts", "Right"))}
          {size("top", t("Oben", "Top"))}
          {size("bottom", t("Unten", "Bottom"))}
        </div>
      </div>
      <div className="labelGroup">
        <h2>{t("Druck", "Printing")}</h2>
        <div className="labelPair">
          {manual && size("start", t("Startposition", "Starting position"), "")}
          {size("copies", t("Kopien je Stufe", "Copies per specimen"), "")}
        </div>
        <Checkbox
          label={t("Schnittmarken", "Crop marks")}
          checked={marks}
          onChange={() => change({ marks: !marks })}
        />
        <Checkbox
          label={t("50-mm-Kontrollstrich", "50 mm scale check")}
          checked={!!template.ruler}
          onChange={() => change({ ruler: !template.ruler })}
        />
        {template.ruler && !canMeasure && (
          <small role="alert">
            {t(
              "Kein Platz für den Kontrollstrich. Lass an einer Seite 9 mm Rand und mindestens 60 mm Länge frei.",
              "No space for the scale check. Allow a 9 mm margin along an edge at least 60 mm long.",
            )}
          </small>
        )}
        {manual && (
          <small>
            {t(
              "Bei angebrochenen Bögen kannst du den ersten freien Platz auf Blatt 1 anklicken.",
              "On a partially used sheet, click the first available slot on sheet 1.",
            )}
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
  sizes = [],
  label = t("Dosenformat", "Box size"),
}: {
  label?: string;
  sheet: Sheet;
  resize: (width: number, height: number) => void;
  custom?: () => void;
  sizes?: Size[];
}) {
  const choices = formats(sizes);
  const size = choices.findIndex((item) => sameSize(sheet, item));
  return (
    <label className="labelSize">
      {label}
      <Select
        value={size}
        onChange={(e) => {
          const choice = choices[Number(e.target.value)];
          if (choice) resize(choice.width, choice.height);
          else custom?.();
        }}
      >
        {size === -1 && (
          <option value="-1" disabled>
            {mm(sheet.width)} × {mm(sheet.height)} mm · {t("Eigenes", "Custom")}
          </option>
        )}
        {choices.map(({ width, height }, i) => (
          <option key={i} value={i}>
            {mm(width)} × {mm(height)} mm
          </option>
        ))}
        {custom && (
          <option value="custom">
            {t("Andere Maße …", "Custom dimensions …")}
          </option>
        )}
      </Select>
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
              {field === "caption"
                ? t("Fußzeile", "Footer")
                : t("Vorbesitz für alle", "Owner on all labels")}
              <input
                className="labelText"
                maxLength={500}
                value={item.text}
                placeholder={
                  field === "provenance"
                    ? t(
                        "Leer lassen für Angabe je Stufe",
                        "Leave blank to use each specimen’s entry",
                      )
                    : t("Sammlung ✦ Ort", "Collection ✦ Location")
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
          {t("Rahmen", "Border")}
          <Select
            value={design.frame}
            onChange={(e) =>
              patch({ frame: e.target.value as Design["frame"] })
            }
          >
            <option value="none">{t("Ohne", "None")}</option>
            <option value="single">{t("Einfach", "Single")}</option>
            <option value="double">{t("Doppelt", "Double")}</option>
          </Select>
        </label>
        <Color
          label={t("Linie", "Line")}
          value={design.ink}
          change={(ink) => patch({ ink })}
        />
        <Color
          label={t("Papier", "Paper")}
          value={design.paper}
          change={(paper) => patch({ paper })}
        />
      </div>
      <div className="labelGroup labelFields">
        <div className="tools">
          <h2>{t("Felder", "Fields")}</h2>
          <Button
            size="small"
            appearance="subtle"
            icon={<Add20Regular />}
            disabled={items.length >= maxDesignItems}
            onClick={() => {
              patch({ items: [...items, textItem()] });
              select(items.length);
            }}
          >
            {t("Freitext", "Custom text")}
          </Button>
        </div>
        {items.map(({ visible, field, text }, i) => {
          const title =
            field === "text"
              ? text || fields[field]()
              : field === "companions"
                ? t("Paragenese separat", "Separate associated minerals")
                : fields[field]();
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
                aria-label={t(`${title} anzeigen`, `Show ${title}`)}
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
                  aria-label={t(`${title} entfernen`, `Remove ${title}`)}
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

function VariableText({
  value,
  change,
}: {
  value: string;
  change: (text: string) => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  const title = t("Platzhalter einfügen", "Insert placeholder");
  return (
    <div className="variableText">
      <input
        className="labelText"
        ref={input}
        aria-label={t("Inhalt", "Content")}
        maxLength={500}
        value={value}
        onChange={(e) => change(e.target.value)}
      />
      <Menu>
        <MenuTrigger disableButtonEnhancement>
          <Button
            size="small"
            appearance="subtle"
            aria-label={title}
            title={title}
            icon={<Add20Regular />}
          />
        </MenuTrigger>
        <MenuPopover>
          <MenuList>
            {Object.values(placeholders).map(([de, en]) => {
              const name = t(de, en);
              const token = "{" + name + "}";
              return (
                <MenuItem
                  key={de}
                  onClick={() => {
                    const el = input.current;
                    if (!el) return;
                    const start = el.selectionStart ?? value.length;
                    const end = el.selectionEnd ?? value.length;
                    const text =
                      value.slice(0, start) + token + value.slice(end);
                    if (text.length > 500) return;
                    change(text);
                    requestAnimationFrame(() => {
                      el.focus();
                      el.setSelectionRange(
                        start + token.length,
                        start + token.length,
                      );
                    });
                  }}
                >
                  {token}
                </MenuItem>
              );
            })}
          </MenuList>
        </MenuPopover>
      </Menu>
    </div>
  );
}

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
  const aligns = [
    ["left", t("Linksbündig", "Align left"), TextAlignLeft20Regular],
    ["center", t("Zentriert", "Center"), TextAlignCenter20Regular],
    ["right", t("Rechtsbündig", "Align right"), TextAlignRight20Regular],
  ] as const;

  const item = design.items[selection];
  if (!item?.visible)
    return (
      <span className="labelHint">
        {t("Feld zum Bearbeiten auswählen", "Select a field to edit")}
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
          label={t("Mit Paragenese", "Include associated minerals")}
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
      {field === "text" && (
        <VariableText value={item.text} change={(text) => edit({ text })} />
      )}
      {(field === "caption" || field === "provenance") && (
        <input
          className="labelText"
          aria-label={t("Inhalt", "Content")}
          placeholder={
            field === "provenance"
              ? t(
                  "Leer lassen für Angabe je Stufe",
                  "Leave blank to use each specimen’s entry",
                )
              : undefined
          }
          title={
            field === "provenance"
              ? t(
                  "Dieser Text ersetzt den Vorbesitz jeder Stufe.",
                  "This text replaces each specimen’s previous owner.",
                )
              : field === "caption"
                ? t(
                    "Mit ✦ kannst du Sammlung und Ort trennen.",
                    "Use ✦ to separate collection and location.",
                  )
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
      <strong>{fields[field]()}</strong>
      {settings && compact ? (
        <Popover positioning="below-start">
          <PopoverTrigger disableButtonEnhancement>
            <Button
              size="small"
              appearance="subtle"
              title={t(
                `${fields[field]()} bearbeiten`,
                `Edit ${fields[field]()}`,
              )}
              aria-label={t("Feldinhalt bearbeiten", "Edit field content")}
              icon={<Edit20Regular />}
            />
          </PopoverTrigger>
          <PopoverSurface>
            <h2>{fields[field]()}</h2>
            {settings}
          </PopoverSurface>
        </Popover>
      ) : (
        settings
      )}
      {isText(field) && (
        <div className="labelFont">
          <Select
            aria-label={t("Schriftart", "Font")}
            title={fonts[item.font]}
            value={item.font}
            onChange={(e) => edit({ font: e.target.value as Item["font"] })}
          >
            {Object.entries(fonts).map(([id, font]) => (
              <option key={id} value={id}>
                {font}
              </option>
            ))}
          </Select>
          <Numeric
            label={t("Schriftgröße", "Font size")}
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
            title={t("Fett", "Bold")}
            aria-label={t("Fett", "Bold")}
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
            {t("Logo laden …", "Load logo …")}
            <input
              type="file"
              accept=".svg,.png,.jpg,.jpeg,image/svg+xml,image/png,image/jpeg"
              aria-label={t(
                "Logo als SVG, PNG oder JPEG laden",
                "Load an SVG, PNG or JPEG logo",
              )}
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
              {t("Kristall verwenden", "Use crystal")}
            </Button>
          )}
        </>
      )}
      {field === "qr" && (
        <span className="labelHint">
          {t("Enthält die Stufennummer.", "Contains the specimen number.")}
        </span>
      )}
      {field !== "qr" && !(field === "logo" && design.logo) && (
        <Color
          label={t("Farbe", "Color")}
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
          label={["X", "Y", t("Breite", "Width"), t("Höhe", "Height")][i]}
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
        title={t(
          "Position und Größe automatisch bestimmen",
          "Set position and size automatically",
        )}
        aria-label={t(
          "Position und Größe zurücksetzen",
          "Reset position and size",
        )}
        icon={<ArrowReset20Regular />}
        onClick={() => move()}
      />
    </div>
  );
}
