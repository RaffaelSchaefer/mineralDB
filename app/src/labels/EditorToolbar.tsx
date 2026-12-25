import { t } from "../i18n.ts";

import {
  Button,
  Select,
  Popover,
  PopoverSurface,
  PopoverTrigger,
} from "@fluentui/react-components";
import {
  Eye20Regular,
  TableSimple20Regular,
  BorderInside20Regular,
  Grid20Regular,
  QuestionCircle20Regular,
  Target20Regular,
} from "@fluentui/react-icons";
import { BoxSize, mm } from "./Controls";
import type { Size } from "./order";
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
              "Esc hebt die Auswahl auf. Entf blendet das Feld aus. Strg/⌘+S speichert. Strg/⌘+Z macht eine Änderung rückgängig, Strg+Y oder Umschalt+⌘+Z stellt sie wieder her.",
              "Esc clears selection. Delete hides the field. Ctrl/⌘+S saves. Ctrl/⌘+Z undoes an edit. Ctrl+Y or Shift+⌘+Z redoes it.",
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
              "Der runde Pfeil neben „Position und Größe“ setzt das Feld wieder an die automatische Position.",
              "Use the circular arrow next to “Position and size” to restore automatic positioning.",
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
  sizes,
  resize,
  custom,
  compare,
  preview,
  setPreview,
}: {
  sheet: Sheet;
  guides: Guides;
  setGuides: (guides: Guides) => void;
  sizes: Size[];
  resize: (width: number, height: number) => void;
  custom: () => void;
  compare?: () => void;
  preview: boolean;
  setPreview: (preview: boolean) => void;
}) {
  const grid = t("Raster und Ausrichtung", "Grid and alignment");
  const proof = t("Druckansicht", "Print view");
  const comparison = t("Größen vergleichen", "Compare sizes");
  return (
    <div className="canvasBar">
      <BoxSize
        label={t("Vorschauformat", "Preview size")}
        sheet={sheet}
        sizes={sizes}
        resize={resize}
        custom={custom}
      />
      <Button
        appearance="subtle"
        icon={<TableSimple20Regular />}
        disabled={!compare}
        onClick={compare}
        aria-label={comparison}
        title={comparison}
      >
        <span className="compareText">{t("Vergleichen", "Compare")}</span>
      </Button>
      <div className="canvasTools">
        <Button
          appearance="subtle"
          aria-pressed={preview}
          icon={<Eye20Regular />}
          title={proof}
          aria-label={proof}
          onClick={() => setPreview(!preview)}
        >
          <span className="proofText">{t("Vorschau", "Preview")}</span>
        </Button>
        <Popover positioning="below-end">
          <PopoverTrigger disableButtonEnhancement>
            <Button
              appearance="subtle"
              disabled={preview}
              icon={<Grid20Regular />}
              title={grid}
              aria-label={grid}
            />
          </PopoverTrigger>
          <PopoverSurface className="guideMenu" aria-label={grid}>
            <label
              className="gridStep"
              title={t(
                "Rasterweite in Millimetern",
                "Grid spacing in millimeters",
              )}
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
              {t("Achsen", "Guides")}
            </Button>
            <Button
              size="small"
              appearance="subtle"
              title={t(
                "An Raster und Achsen einrasten",
                "Snap to grid and guides",
              )}
              aria-label={t("Einrasten", "Snap")}
              aria-pressed={guides.snap}
              disabled={!guides.axes && !guides.grid}
              icon={<Target20Regular />}
              onClick={() => setGuides({ ...guides, snap: !guides.snap })}
            >
              {t("Einrasten", "Snap")}
            </Button>
          </PopoverSurface>
        </Popover>
        <Help />
      </div>
    </div>
  );
}
