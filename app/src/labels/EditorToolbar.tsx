import { language, t } from "../i18n.ts";
import { useLayoutEffect, useRef, useState } from "react";
import {
  Button,
  Select,
  Popover,
  PopoverSurface,
  PopoverTrigger,
} from "@fluentui/react-components";
import {
  AlignCenterHorizontal20Regular,
  AlignCenterVertical20Regular,
  BorderInside20Regular,
  Grid20Regular,
  QuestionCircle20Regular,
  Target20Regular,
} from "@fluentui/react-icons";
import { FieldTools, mm, type EditProps } from "./Controls";
import type { Box } from "./design";
import type { Sheet } from "./sheet";
import type { Guides } from "./alignment";

function Help() {
  return (
    <Popover positioning="below-end">
      <PopoverTrigger disableButtonEnhancement>
        <Button
          appearance="subtle"
          size="small"
          title={t(
            "Bedienung und Tastenkürzel",
            "Controls and keyboard shortcuts",
          )}
          aria-label={t(
            "Bedienung und Tastenkürzel",
            "Controls and keyboard shortcuts",
          )}
          icon={<QuestionCircle20Regular />}
        />
      </PopoverTrigger>
      <PopoverSurface
        className="labelHelp"
        aria-label={t("Bedienung", "Controls")}
      >
        <h2>{t("Bedienung", "Controls")}</h2>
        <dl>
          <dt>{t("Vorschau", "Preview")}</dt>
          <dd>
            {t(
              "Bei leerem Druckauftrag siehst du eine Beispielstufe. Beim Drucken passt sich das Design an die Größe jeder Dose an.",
              "If the print job is empty, the preview shows a sample specimen. When printed, the design adapts to each box size.",
            )}
          </dd>
          <dt>{t("Verschieben", "Move")}</dt>
          <dd>
            {t(
              "Feld ziehen oder mit Pfeiltasten um 0,1 mm verschieben. Mit Umschalt sind es 1 mm.",
              "Drag a field or use the arrow keys to move it by 0.1 mm. Hold Shift to move by 1 mm.",
            )}
          </dd>
          <dt>{t("Größe ändern", "Resize")}</dt>
          <dd>
            {t(
              "Eine Ecke ziehen oder Maße in Millimetern eingeben.",
              "Drag any corner or enter dimensions in millimeters.",
            )}
          </dd>
          <dt>{t("Tastatur", "Keyboard")}</dt>
          <dd>
            {t(
              "Entf blendet das gewählte Feld aus. Strg/⌘+Z macht eine Änderung rückgängig, Strg+Y oder Umschalt+⌘+Z stellt sie wieder her.",
              "Delete hides the selected field. Ctrl/⌘+Z undoes an edit. Ctrl+Y or Shift+⌘+Z redoes it.",
            )}
          </dd>
          <dt>{t("Einrasten", "Snap")}</dt>
          <dd>
            {t(
              "Hilfslinien zeigen die Mitte und Kanten anderer Felder. Halte Alt gedrückt, um frei zu ziehen.",
              "Guides show the center and edges of other fields. Hold Alt to drag freely.",
            )}
          </dd>
          <dt>{t("Zurücksetzen", "Reset")}</dt>
          <dd>
            {t(
              "Der runde Pfeil neben den Maßen setzt das Feld wieder an die automatische Position.",
              "Use the circular arrow next to the dimensions to restore automatic positioning.",
            )}
          </dd>
        </dl>
        <p>
          {t(
            "Raster und Achsen sind nur im Editor sichtbar.",
            "The grid and guides are only visible in the editor.",
          )}
        </p>
      </PopoverSurface>
    </Popover>
  );
}

export function EditorToolbar({
  sheet,
  guides,
  setGuides,
  box,
  report,
  ...edit
}: EditProps & {
  sheet: Sheet;
  guides: Guides;
  setGuides: (g: Guides) => void;
  box?: Box;
  report: (message: string) => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  useLayoutEffect(() => {
    const el = ref.current!;
    const resize = new ResizeObserver(() => setWidth(el.clientWidth));
    resize.observe(el);
    return () => resize.disconnect();
  }, []);
  const item = edit.design.items[edit.selection];
  const extra =
    item &&
    ["text", "caption", "provenance", "mineral", "logo"].includes(item.field);
  const wideCheckbox = item?.field === "mineral" && language() === "en";
  const overflow = width < (wideCheckbox ? 1020 : extra ? 945 : 790);
  const showNames = overflow || width >= (extra ? 1120 : 960);
  const tools = (
    <>
      <label
        className="gridStep"
        title={t("Rasterweite in Millimetern", "Grid spacing in millimeters")}
      >
        {t("Raster", "Grid")}
        <Select
          value={guides.grid}
          onChange={(e) =>
            setGuides({ ...guides, grid: Number(e.target.value) })
          }
        >
          <option value="0">{t("Aus", "Off")}</option>
          {[0.5, 1, 2, 5, 10].map((n) => (
            <option key={n} value={n}>
              {mm(n)} mm
            </option>
          ))}
        </Select>
      </label>
      <Button
        size="small"
        appearance="subtle"
        title={t(
          "Mittelachsen und Ausrichtungslinien",
          "Center lines and alignment guides",
        )}
        aria-label={t("Achsen", "Guides")}
        aria-pressed={guides.axes}
        icon={<BorderInside20Regular />}
        onClick={() => setGuides({ ...guides, axes: !guides.axes })}
      >
        {showNames ? t("Achsen", "Guides") : undefined}
      </Button>
      <Button
        size="small"
        appearance="subtle"
        title={t("An Raster und Achsen einrasten", "Snap to grid and guides")}
        aria-label={t("Einrasten", "Snap")}
        aria-pressed={guides.snap}
        disabled={!guides.axes && !guides.grid}
        icon={<Target20Regular />}
        onClick={() => setGuides({ ...guides, snap: !guides.snap })}
      >
        {showNames ? t("Einrasten", "Snap") : undefined}
      </Button>
      {box && (
        <>
          <Button
            appearance="subtle"
            size="small"
            title={t("Feld waagerecht zentrieren", "Center field horizontally")}
            aria-label={t("Waagerecht zentrieren", "Center horizontally")}
            icon={<AlignCenterHorizontal20Regular />}
            onClick={() =>
              edit.update(edit.selection, {
                box: { ...box, x: (100 - box.w) / 2 },
              })
            }
          >
            {overflow
              ? t("Waagerecht zentrieren", "Center horizontally")
              : undefined}
          </Button>
          <Button
            appearance="subtle"
            size="small"
            title={t("Feld senkrecht zentrieren", "Center field vertically")}
            aria-label={t("Senkrecht zentrieren", "Center vertically")}
            icon={<AlignCenterVertical20Regular />}
            onClick={() =>
              edit.update(edit.selection, {
                box: { ...box, y: (100 - box.h) / 2 },
              })
            }
          >
            {overflow
              ? t("Senkrecht zentrieren", "Center vertically")
              : undefined}
          </Button>
        </>
      )}
    </>
  );
  return (
    <div ref={ref} className="labelTools">
      <FieldTools
        key={edit.selection}
        {...edit}
        sheet={sheet}
        report={report}
        compact={width < (wideCheckbox ? 850 : 680)}
      />
      {overflow ? (
        <Popover positioning="below-end">
          <PopoverTrigger disableButtonEnhancement>
            <Button
              className="moreGuides"
              title={t("Raster und Ausrichtung", "Grid and alignment")}
              aria-label={t("Raster und Ausrichtung", "Grid and alignment")}
              icon={<Grid20Regular />}
              appearance="subtle"
              size="small"
            >
              {width > 680 ? t("Raster", "Grid") : undefined}
            </Button>
          </PopoverTrigger>
          <PopoverSurface
            className="guideMenu"
            aria-label={t("Raster und Ausrichtung", "Grid and alignment")}
          >
            {tools}
          </PopoverSurface>
        </Popover>
      ) : (
        <div className="inlineGuides">{tools}</div>
      )}
      <Help />
    </div>
  );
}
