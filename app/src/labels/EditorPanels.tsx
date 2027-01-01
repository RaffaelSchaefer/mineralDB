import { useLayoutEffect, useRef } from "react";
import { Button } from "@fluentui/react-components";
import {
  Add20Regular,
  AlignCenterHorizontal20Regular,
  AlignCenterVertical20Regular,
  Camera20Regular,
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
  customItem,
  fieldText,
  fields,
  maxDesignItems,
  textItem,
  type Box,
  type Field,
  type Item,
  type Specimen,
} from "./design";
import { customTitle } from "./customText";
import type { Sheet } from "./sheet";
import {
  GraphicControls,
  ImageFit,
  QrControls,
  type ImageInput,
} from "./GraphicControls";

function fieldName(field: Field) {
  return field === "companions"
    ? t("Paragenese separat", "Separate associated minerals")
    : fields[field]();
}

function fieldPriority(field: Field) {
  return ["photo", "logo", "qr"].includes(field) ? 0 : 1;
}

function FieldIcon({ field }: { field: Field }) {
  if (field === "photo") return <Camera20Regular />;
  if (field === "logo") return <Image20Regular />;
  if (field === "qr") return <QrCode20Regular />;
  if (field === "rule") return <LineHorizontal120Regular />;
  if (field === "text") return <Textbox20Regular />;
  return <TextT20Regular />;
}

export function FieldList({
  entry,
  fields: definitions,
  showLabel,
  design,
  selection,
  select,
  patch,
  update,
}: EditProps & { entry?: Specimen; showLabel: () => void }) {
  const { items } = design;
  const available = items
    .map((_, i) => i)
    .filter((i) => !items[i].visible)
    .sort(
      (a, b) => fieldPriority(items[a].field) - fieldPriority(items[b].field),
    );
  const hidden = available.filter((i) => items[i].custom);
  const hiddenSingles = new Set(
    hidden.map((i) => {
      const ids = items[i].custom?.ids;
      return ids?.length === 1 ? ids[0] : null;
    }),
  );
  function fieldSubtitle(item: Item) {
    if (item.field === "rule") return;
    if (item.field === "logo")
      return design.logo
        ? t("Eigenes Bild", "Custom image")
        : t("Kristall", "Crystal");
    if (item.field === "photo") {
      if (!entry) return;
      if (entry.photo === null)
        return t("Foto nicht verfügbar", "Photo unavailable");
      if (!entry.photo) return t("Kein sichtbares Foto", "No visible photo");
      return item.fit === "cover"
        ? t("Ausfüllen", "Fill")
        : t("Einpassen", "Fit");
    }
    return (
      (entry && fieldText(item, design, entry)) || t("Keine Angabe", "No value")
    );
  }
  function restore(i: number) {
    const { field, text, custom } = items[i];
    const title = custom
      ? customTitle(custom, definitions)
      : field === "logo"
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
  }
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
          const title = item.custom
            ? customTitle(item.custom, definitions)
            : fieldName(field);
          const subtitle = fieldSubtitle(item);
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
                  <strong title={title}>{title}</strong>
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
          <details className="customLabelGroup" open>
            <summary>
              <ChevronRight20Regular />
              {t("Eigene Felder", "Custom fields")}
            </summary>
            {!definitions.size && (
              <p>
                {t(
                  "Lege unter Einstellungen → Eigene Felder zum Beispiel Gewicht oder Länge an.",
                  "Add fields such as weight or length in Settings → Custom fields.",
                )}
              </p>
            )}
            {hidden.map(restore)}
            {[...definitions.values()]
              .filter((f) => !hiddenSingles.has(f.id))
              .map((definition) => (
                <div className="layerItem" key={"custom-" + definition.id}>
                  <button
                    type="button"
                    className="plain layerAdd"
                    title={definition.name}
                    disabled={items.length >= maxDesignItems}
                    onClick={() => {
                      patch({ items: [...items, customItem(definition)] });
                      select(items.length);
                    }}
                  >
                    <Add20Regular />
                    <span>{definition.name}</span>
                    {definition.unit && <small>{definition.unit}</small>}
                  </button>
                </div>
              ))}
          </details>
          {available.filter((i) => !items[i].custom).map(restore)}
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
  properties,
  loadImage,
  loadingImage,
  ...edit
}: EditProps &
  ImageInput & {
    sheet: Sheet;
    properties: boolean;
    box?: Box;
    entry?: Specimen;
  }) {
  const { selection, design, select, update, patch } = edit;
  const item = design.items[selection];
  const image = { design, patch, loadImage, loadingImage };
  const photoControls = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    // Beim Hinzufügen oder im schmalen Fenster verschwindet der fokussierte Knopf.
    if (!properties || !photoControls.current) return;
    const active = document.activeElement;
    if (active === document.body || !active?.getClientRects().length)
      photoControls.current
        .querySelector<HTMLButtonElement>('button[aria-pressed="true"]')
        ?.focus();
  }, [selection, properties]);
  const title = item?.custom
    ? customTitle(item.custom, edit.fields)
    : item
      ? fields[item.field]()
      : t("Etikett", "Label");
  const dismiss = t("Feldauswahl aufheben", "Deselect field");
  return (
    <aside
      className="labelPanel fieldPanel"
      aria-label={t("Eigenschaften", "Properties")}
    >
      <div className="panelHeading">
        <h2 title={title}>{title}</h2>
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
              {item.field === "photo" ? (
                <div className="graphicControl" ref={photoControls}>
                  <ImageFit
                    value={item.fit ?? "contain"}
                    change={(fit) => update(selection, { fit })}
                  />
                  <small>
                    {t(
                      "Pro Stufe erscheint der erste sichtbare Favorit, sonst das erste sichtbare Foto. Ohne sichtbares Foto bleibt das Feld leer.",
                      "Each label shows the first visible favorite or, if none, the first visible photo. If no photos are visible, the field stays blank.",
                    )}
                  </small>
                </div>
              ) : item.field === "qr" ? (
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
                  {item.custom
                    ? t("Textfeld löschen", "Delete text box")
                    : t("Freitext löschen", "Delete custom text")}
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
