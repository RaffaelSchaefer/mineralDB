import { type ReactNode, useState } from "react";
import { Button, Select } from "@fluentui/react-components";
import {
  Add20Regular,
  ChevronRight20Regular,
  Delete20Regular,
  Edit20Regular,
  ArrowLeft20Regular,
  Document20Regular,
} from "@fluentui/react-icons";
import { t } from "../i18n";
import { BoxSize, Numeric, PaperControls, mm } from "./Controls";
import { PaperProfiles } from "./PaperProfiles";
import {
  formats,
  sameSize,
  validSize,
  type PaperSettings,
  type PrintSettings,
  type Profile,
  type Size,
} from "./order";
import { designName, designKey, type Draft } from "./templates";
import type { Sheet, SheetLayout } from "./sheet";
import type { Packing } from "./packing";
import { rulerMarks } from "./cuts";
import { pagesText } from "./UI";

type Plan = SheetLayout | { error: string };
type Props = {
  draft: Draft;
  designs: Draft[];
  select: (id: string) => void;
  edit: () => void;
  children: ReactNode;
  selectedOwner?: string;
  printSettings: PrintSettings;
  plans: Record<Packing, Plan>;
  settings: boolean;
  showSettings: (open: boolean) => void;
  profiles: Profile[];
  setProfiles: (profiles: Profile[]) => void;
  apply: (settings: PrintSettings) => void;
  savedSizes: Size[];
  saveSizes: (sizes: Size[]) => void;
  change: (patch: Partial<PaperSettings>) => void;
  askReset: (open: boolean) => void;
};
export function PrintOptions({
  draft,
  designs,
  select,
  edit,
  children,
  selectedOwner,
  printSettings,
  plans,
  settings,
  showSettings,
  profiles,
  setProfiles,
  apply,
  savedSizes,
  saveSizes,
  change,
  askReset,
}: Props) {
  const { sheet, mode, ruler } = printSettings;
  const manual = mode === "manual";
  const layout = plans[mode];
  const canMeasure =
    layout.error === null && rulerMarks(sheet, layout).length > 0;
  const [custom, setCustom] = useState(
    !formats(savedSizes).some((item) => sameSize(sheet, item)),
  );
  const setSheet = (next: Sheet) => change({ sheet: next });
  const changeSize = (width: number, height: number) =>
    setSheet({ ...sheet, width, height, start: 1 });
  const modes = {
    cut: t("Gerade Schnitte", "Straight cuts"),
    paper: t("Papier sparen", "Save paper"),
    manual: t("Vorgestanzter Bogen", "Pre-cut sheet"),
  } as const;
  const sameGap = Object.is(sheet.gapX, sheet.gapY);
  const format =
    sheet.format === "custom"
      ? t("Eigenes Format", "Custom size")
      : "DIN " + sheet.format;
  const content = (field: "provenance" | "caption") =>
    draft.design.items.find((i) => i.visible && i.field === field)?.text.trim();
  const owner = content("provenance");
  const footer = content("caption");

  const layoutChoice = (
    <label className="labelSize">
      {t("Anordnung", "Layout")}
      <Select
        value={mode}
        onChange={(e) => {
          apply({ ...printSettings, mode: e.target.value as Packing });
        }}
      >
        {(["cut", "paper", "manual"] as const).map((key) => {
          const plan = plans[key];
          return (
            <option key={key} value={key}>
              {modes[key]}
              {plan.error === null && key !== "manual" && key !== mode
                ? " · " + pagesText(plan.pages)
                : ""}
            </option>
          );
        })}
      </Select>
    </label>
  );
  const sheetTitle = t("Blatt & Druck", "Paper & printing");
  return (
    <aside
      className="printOptions labelPanel"
      aria-label={t("Druckeinstellungen", "Print settings")}
    >
      {settings ? (
        <>
          <div className="paperTitle">
            <Button
              appearance="subtle"
              aria-label={t("Zurück zu den Einstellungen", "Back to settings")}
              icon={<ArrowLeft20Regular />}
              onClick={() => showSettings(false)}
            />
            <h2>{sheetTitle}</h2>
          </div>
          <div className="scroll" key="paper">
            <div className="labelGroup">{layoutChoice}</div>
            <PaperProfiles
              settings={printSettings}
              profiles={profiles}
              change={setProfiles}
              apply={(profile) => {
                apply(profile);
                setCustom(
                  !formats(savedSizes).some((item) =>
                    sameSize(profile.sheet, item),
                  ),
                );
              }}
            />

            <PaperControls
              sizes={savedSizes}
              canMeasure={canMeasure}
              template={printSettings}
              manual={manual}
              change={change}
            />

            <div className="labelGroup">
              {savedSizes.length > 0 && (
                <>
                  <h2>{t("Eigene Dosenformate", "Custom box sizes")}</h2>
                  {savedSizes.map((item, i) => (
                    <div className="sheetChoice" key={i}>
                      {mm(item.width)} × {mm(item.height)} mm
                      <Button
                        size="small"
                        appearance="subtle"
                        icon={<Delete20Regular />}
                        title={t(
                          "Aus den Formaten entfernen",
                          "Remove from saved sizes",
                        )}
                        aria-label={
                          t("Format entfernen", "Remove size") +
                          " " +
                          mm(item.width) +
                          " × " +
                          mm(item.height)
                        }
                        onClick={() => {
                          saveSizes(savedSizes.filter((a) => a !== item));
                          if (sameSize(item, sheet)) setCustom(true);
                        }}
                      />
                    </div>
                  ))}
                </>
              )}
              <Button appearance="subtle" onClick={() => askReset(true)}>
                {t("Druckeinstellungen zurücksetzen", "Reset print settings")}
              </Button>
            </div>
          </div>
        </>
      ) : (
        <div className="scroll" key="overview">
          <div className="labelGroup">
            <div className="designChoice">
              <label className="labelSize">
                <strong>Design</strong>
                <Select
                  value={designKey(draft)}
                  onChange={(e) => select(e.target.value)}
                >
                  {designs.map((d) => (
                    <option key={designKey(d)} value={designKey(d)}>
                      {designName(d)}
                    </option>
                  ))}
                </Select>
              </label>
              <Button
                icon={<Edit20Regular />}
                appearance="subtle"
                title={t("Design bearbeiten", "Edit design")}
                aria-label={t("Design bearbeiten", "Edit design")}
                disabled={layout.error !== null}
                onClick={edit}
              />
            </div>
            {children}
            {(owner !== undefined || footer) && (
              <div className="printContent">
                {owner !== undefined && (
                  <div data-fixed={!!owner || undefined}>
                    <strong>
                      {owner
                        ? t("Vorbesitz für alle", "Owner on all labels")
                        : t("Vorbesitz", "Previous owner")}
                    </strong>{" "}
                    {owner || selectedOwner || t("je Stufe", "per specimen")}
                  </div>
                )}
                {footer && (
                  <div>
                    <strong>{t("Fußzeile", "Footer")}</strong> {footer}
                  </div>
                )}
              </div>
            )}
          </div>
          <div className="labelGroup">
            <h2>{t("Etikettenformat", "Label size")}</h2>
            {manual ? (
              <p>
                {mm(sheet.width)} × {mm(sheet.height)} mm
              </p>
            ) : (
              <>
                <div className="sizeDefaults">
                  <BoxSize
                    sizes={savedSizes}
                    label={t("Standardgröße", "Default size")}
                    sheet={sheet}
                    resize={(w, h) => {
                      setCustom(false);
                      changeSize(w, h);
                    }}
                    custom={() => setCustom(true)}
                  />
                  {sameGap ? (
                    <Numeric
                      label={t("Abstand", "Spacing")}
                      sheet
                      value={sheet.gapX}
                      change={(gap) =>
                        setSheet({ ...sheet, gapX: gap, gapY: gap })
                      }
                    />
                  ) : (
                    <label className="labelSize">
                      {t("Abstand", "Spacing")}
                      <Button onClick={() => showSettings(true)}>
                        {mm(sheet.gapX)} × {mm(sheet.gapY)} mm
                      </Button>
                    </label>
                  )}
                </div>
                {custom && (
                  <div className="labelPair">
                    <Numeric
                      label={t("Breite", "Width")}
                      sheet
                      value={sheet.width}
                      change={(w) => changeSize(w, sheet.height)}
                    />
                    <Numeric
                      label={t("Höhe", "Height")}
                      sheet
                      value={sheet.height}
                      change={(h) => changeSize(sheet.width, h)}
                    />
                  </div>
                )}
                {custom &&
                  validSize(sheet) &&
                  !formats(savedSizes).some((item) =>
                    sameSize(item, sheet),
                  ) && (
                    <Button
                      size="small"
                      appearance="subtle"
                      icon={<Add20Regular />}
                      onClick={() => {
                        saveSizes([
                          ...savedSizes,
                          { width: sheet.width, height: sheet.height },
                        ]);
                        setCustom(false);
                      }}
                    >
                      {t("Als Dosenformat speichern", "Save as box size")}
                    </Button>
                  )}
              </>
            )}
            {layoutChoice}
          </div>
          <div className="labelGroup paperOverview">
            <button
              type="button"
              className="plain sheetLink"
              aria-label={sheetTitle}
              onClick={() => showSettings(true)}
            >
              <Document20Regular />
              <span>
                <strong>{sheetTitle}</strong>
                <span>
                  {" "}
                  {format}
                  {layout.error === null
                    ? " · " +
                      (layout.width > layout.height
                        ? t("Querformat", "Landscape")
                        : t("Hochformat", "Portrait"))
                    : ""}
                </span>
              </span>
              <ChevronRight20Regular />
            </button>
            {sheet.copies > 1 && (
              <span>
                {t(
                  `${sheet.copies} Kopien je Stufe`,
                  `${sheet.copies} copies per specimen`,
                )}
              </span>
            )}
            {ruler && !canMeasure && layout.error === null && (
              <small role="alert">
                {t(
                  "Kein Rand für den 50-mm-Kontrollstrich.",
                  "No room for the 50 mm scale check.",
                )}
              </small>
            )}
          </div>
        </div>
      )}
    </aside>
  );
}
