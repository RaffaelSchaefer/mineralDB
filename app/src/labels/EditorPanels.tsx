import { useLayoutEffect, useRef } from "react";
import { Button } from "@fluentui/react-components";
import {
  Add20Regular,
  AlignCenterHorizontal20Regular,
  AlignCenterVertical20Regular,
  Dismiss20Regular,
  Delete20Regular,
  EyeOff20Regular,
  Image20Regular,
  ChevronRight20Regular,
  QrCode20Regular,
  LineHorizontal120Regular,
  TextT20Regular,
  Textbox20Regular,
} from "@fluentui/react-icons";
import { t } from "../i18n";
import {
  BoxControls,
  DesignControls,
  FieldTools,
  Position,
  type EditProps,
} from "./Controls";
import {
  fieldText,
  fields,
  maxDesignItems,
  textItem,
  type Box,
  type Field,
  type Specimen,
} from "./design";
import type { Sheet } from "./sheet";
import {
  GraphicControls,
  QrControls,
  type ImageInput,
} from "./GraphicControls";

function fieldName(field: Field) {
  return field === "companions"
    ? t("Paragenese separat", "Separate associated minerals")
    : fields[field]();
}

function fieldPriority(field: Field) {
  return field === "logo" || field === "qr" ? 0 : 1;
}

function FieldIcon({ field }: { field: Field }) {
  if (field === "logo") return <Image20Regular />;
  if (field === "qr") return <QrCode20Regular />;
  if (field === "rule") return <LineHorizontal120Regular />;
  if (field === "text") return <Textbox20Regular />;
  return <TextT20Regular />;
}

export function FieldList({
  entry,
  showLabel,
  design,
  selection,
  select,
  patch,
  update,
}: EditProps & { entry?: Specimen; showLabel: () => void }) {
  const { items } = design;
  const available = items
    .map(({ field, visible, text }, i) => ({ field, visible, text, i }))
    .filter(({ visible }) => !visible)
    .sort((a, b) => fieldPriority(a.field) - fieldPriority(b.field));
  const active = useRef<HTMLButtonElement>(null);
  useLayoutEffect(() => {
    active.current?.scrollIntoView({ block: "nearest" });
  }, [selection]);
  return (
    <aside className="labelPanel layerPanel" aria-label={t("Felder", "Fields")}>
      <div className="panelHeading">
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
      <div className="scroll layerList">
        {items.map((item, i) => {
          if (!item.visible) return null;
          const { field } = item;
          const title = fieldName(field);
          const value = entry && fieldText(item, design, entry);
          const subtitle =
            field === "logo"
              ? design.logo
                ? t("Eigenes Bild", "Custom image")
                : t("Kristall", "Crystal")
              : field === "rule"
                ? undefined
                : value || t("Keine Angabe", "No value");
          const hide = t(`${title} ausblenden`, `Hide ${title}`);
          return (
            <div
              key={i}
              className="layerItem"
              data-current={selection === i || undefined}
            >
              <button
                type="button"
                className="plain layerLabel"
                aria-label={title}
                aria-pressed={i === selection}
                ref={selection === i ? active : undefined}
                onClick={() => select(i)}
              >
                <FieldIcon field={field} />
                <span>
                  <strong>{title}</strong>
                  {subtitle && <span title={subtitle}>{subtitle}</span>}
                </span>
              </button>
              <Button
                size="small"
                appearance="subtle"
                icon={<EyeOff20Regular />}
                title={hide}
                aria-label={hide}
                onClick={() => {
                  update(i, { visible: false });
                  if (selection === i) select(-1);
                }}
              />
            </div>
          );
        })}
        <div className="moreFields">
          <h2>{t("Feld hinzufügen", "Add field")}</h2>
          {available.map(({ field, text, i }) => {
            const title =
              field === "logo"
                ? t("Logo oder Bild", "Logo or image")
                : field === "text" && text
                  ? text
                  : fieldName(field);
            return (
              <div className="layerItem" key={i}>
                <button
                  type="button"
                  className="plain layerAdd"
                  title={title}
                  onClick={() => {
                    update(i, { visible: true });
                    select(i);
                  }}
                >
                  <Add20Regular />
                  <span>{title}</span>
                </button>
                {field === "text" && (
                  <Button
                    size="small"
                    appearance="subtle"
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
      </div>
      <button
        type="button"
        className="plain labelAppearance"
        aria-pressed={selection < 0}
        onClick={showLabel}
      >
        {design.background ? (
          <img src={design.background.image} alt="" />
        ) : (
          <Image20Regular />
        )}
        <span>{t("Hintergrund & Rahmen", "Background & border")}</span>
        <ChevronRight20Regular />
      </button>
    </aside>
  );
}

export function Inspector({
  box,
  sheet,
  entry,
  loadImage,
  loadingImage,
  ...edit
}: EditProps &
  ImageInput & {
    sheet: Sheet;
    box?: Box;
    entry?: Specimen;
  }) {
  const { selection, design, select, update, patch } = edit;
  const item = design.items[selection];
  const image = { design, patch, loadImage, loadingImage };
  const title = item ? fields[item.field]() : t("Etikett", "Label");
  const dismiss = t("Feldauswahl aufheben", "Deselect field");
  return (
    <aside
      className="labelPanel fieldPanel"
      aria-label={t("Eigenschaften", "Properties")}
    >
      <div className="panelHeading">
        <h2>{title}</h2>
        {item && (
          <Button
            size="small"
            appearance="subtle"
            icon={<Dismiss20Regular />}
            aria-label={dismiss}
            title={dismiss}
            onClick={() => select(-1)}
          />
        )}
      </div>
      <div className="scroll" key={selection}>
        {item && box ? (
          <>
            <div className="labelGroup">
              {item.field === "logo" && (
                <GraphicControls {...image} kind="logo" />
              )}
              {item.field === "qr" ? (
                <QrControls {...edit} code={entry?.code} />
              ) : (
                <FieldTools {...edit} sheet={sheet} />
              )}
            </div>
            <div className="labelGroup">
              <Position
                sheet={sheet}
                box={box}
                move={(next) => update(selection, { box: next })}
              />
              <div className="centerTools">
                <Button
                  appearance="subtle"
                  size="small"
                  icon={<AlignCenterHorizontal20Regular />}
                  aria-label={t("Waagerecht zentrieren", "Center horizontally")}
                  title={t(
                    "Feld waagerecht zentrieren",
                    "Center field horizontally",
                  )}
                  onClick={() =>
                    update(selection, { box: { ...box, x: (100 - box.w) / 2 } })
                  }
                >
                  {t("Horizontal", "Horizontal")}
                </Button>
                <Button
                  appearance="subtle"
                  size="small"
                  icon={<AlignCenterVertical20Regular />}
                  aria-label={t("Senkrecht zentrieren", "Center vertically")}
                  title={t(
                    "Feld senkrecht zentrieren",
                    "Center field vertically",
                  )}
                  onClick={() =>
                    update(selection, { box: { ...box, y: (100 - box.h) / 2 } })
                  }
                >
                  {t("Vertikal", "Vertical")}
                </Button>
              </div>
            </div>
            <div className="labelGroup">
              <Button
                appearance="subtle"
                icon={<EyeOff20Regular />}
                onClick={() => {
                  update(selection, { visible: false });
                  select(-1);
                }}
              >
                {t("Feld ausblenden", "Hide field")}
              </Button>
              {item.field === "text" && (
                <Button
                  appearance="subtle"
                  icon={<Delete20Regular />}
                  onClick={() => {
                    patch({
                      items: design.items.filter((_, k) => k !== selection),
                    });
                    select(-1);
                  }}
                >
                  {t("Freitext löschen", "Delete custom text")}
                </Button>
              )}
            </div>
          </>
        ) : (
          <>
            <DesignControls {...edit} />
            <div className="labelGroup">
              <GraphicControls {...image} kind="background" />
            </div>
            {design.preset === "Sammlungsdose" && <BoxControls {...edit} />}
            <div className="labelGroup inspectorHint">
              <p>
                {t(
                  "Wähle ein Feld auf dem Etikett oder in der Liste, um es zu bearbeiten.",
                  "Select a field on the label or in the list to edit it.",
                )}
              </p>
              <p>
                {t(
                  "Das Design passt sich beim Drucken an die Maße jeder Dose an.",
                  "The design adapts to each box size when printing.",
                )}
              </p>
            </div>
          </>
        )}
      </div>
    </aside>
  );
}
