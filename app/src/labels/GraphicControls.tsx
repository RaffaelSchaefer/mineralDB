import { useRef } from "react";
import { Button, Spinner } from "@fluentui/react-components";
import {
  Add20Regular,
  ArrowUpload20Regular,
  Delete20Regular,
  Image20Regular,
} from "@fluentui/react-icons";
import { t } from "../i18n";
import type { EditProps } from "./Controls";
import { qrContent, qrLinkIssue } from "./design";
import { imageAccept, type imageLimits } from "./logo";

type ImageKind = keyof typeof imageLimits;
export type ImageInput = {
  loadImage: (kind: ImageKind, file: File) => void;
  loadingImage?: ImageKind;
};

type Fit = "cover" | "contain";

export function ImageFit({
  value,
  change,
}: {
  value: Fit;
  change: (fit: Fit) => void;
}) {
  return (
    <fieldset
      className="studioSwitch"
      aria-label={t("Bildanpassung", "Image fit")}
    >
      <button
        type="button"
        className="plain"
        aria-pressed={value === "cover"}
        title={t("Ränder bei Bedarf beschneiden", "Crop the edges if needed")}
        onClick={() => change("cover")}
      >
        {t("Ausfüllen", "Fill")}
      </button>
      <button
        type="button"
        className="plain"
        aria-pressed={value === "contain"}
        title={t("Ganzes Bild anzeigen", "Show the entire image")}
        onClick={() => change("contain")}
      >
        {t("Einpassen", "Fit")}
      </button>
    </fieldset>
  );
}

function Opacity({
  value,
  change,
}: {
  value: number;
  change: (value: number, gesture?: symbol) => void;
}) {
  const drag = useRef<symbol | undefined>(undefined);
  const percent = Math.round(value * 100);
  return (
    <label className="imageOpacity">
      <span>{t("Deckkraft", "Opacity")}</span>
      <output>{percent} %</output>
      <input
        type="range"
        min={0}
        max={100}
        step={1}
        aria-label={t("Deckkraft", "Opacity")}
        aria-valuetext={percent + " %"}
        value={percent}
        onPointerDown={() => {
          drag.current = Symbol();
        }}
        onPointerUp={() => {
          drag.current = undefined;
        }}
        onPointerCancel={() => {
          drag.current = undefined;
        }}
        onBlur={() => {
          drag.current = undefined;
        }}
        onChange={(e) => change(e.target.valueAsNumber / 100, drag.current)}
      />
    </label>
  );
}

export function GraphicControls({
  design,
  patch,
  kind,
  loadImage,
  loadingImage,
}: Pick<EditProps, "design" | "patch"> & ImageInput & { kind: ImageKind }) {
  const logo = kind === "logo";
  const bg = design.background;
  const source = logo ? design.logo : bg?.image;
  const title = logo
    ? t("Bild oder Icon", "Image or icon")
    : t("Hintergrundbild", "Background image");
  const label = logo
    ? t("Bild als Logo laden", "Load logo image")
    : t("Hintergrundbild laden", "Load background image");
  const remove = t("Hintergrundbild entfernen", "Remove background image");
  return (
    <div className="graphicControl">
      <div className="graphicTitle">
        <h2>{title}</h2>
        {source && !logo && (
          <Button
            size="small"
            appearance="subtle"
            icon={<Delete20Regular />}
            title={remove}
            aria-label={remove}
            onClick={() => patch({ background: undefined })}
          />
        )}
      </div>
      <label className="labelUpload" data-loaded={!!source || undefined}>
        {loadingImage === kind ? (
          <Spinner size="tiny" />
        ) : source ? (
          <img alt="" src={source} />
        ) : (
          <Image20Regular />
        )}
        <span>
          <strong>
            {source
              ? t("Bild wechseln …", "Replace image …")
              : t("Bild auswählen …", "Choose image …")}
          </strong>
          {!source && <small>PNG, JPEG, WebP, GIF, SVG</small>}
        </span>
        {source && <ArrowUpload20Regular />}
        <input
          type="file"
          accept={imageAccept}
          aria-label={label}
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = "";
            if (file) loadImage(kind, file);
          }}
        />
      </label>
      {!logo && bg && (
        <ImageFit
          value={bg.fit}
          change={(fit) => patch({ background: { ...bg, fit } })}
        />
      )}
      {logo && source && (
        <Opacity
          value={design.logoOpacity ?? 1}
          change={(opacity, gesture) =>
            patch({ logoOpacity: opacity }, gesture)
          }
        />
      )}
      {!logo && bg && (
        <Opacity
          value={bg.opacity}
          change={(opacity, gesture) =>
            patch({ background: { ...bg, opacity } }, gesture)
          }
        />
      )}
      {source && logo && (
        <Button
          appearance="subtle"
          onClick={() => patch({ logo: undefined, logoOpacity: undefined })}
        >
          {t("Kristall verwenden", "Use crystal")}
        </Button>
      )}
    </div>
  );
}

export function QrControls({
  design,
  patch,
  code,
}: Pick<EditProps, "design" | "patch"> & { code?: string }) {
  const link = design.qrLink;
  const input = useRef<HTMLTextAreaElement>(null);
  const previous = useRef("");
  const typing = useRef<symbol | undefined>(undefined);
  const issue = link !== undefined && qrLinkIssue(link);
  const target = code === undefined ? undefined : qrContent(code, link);
  const token = t("{Nummer}", "{Number}");
  function insertNumber() {
    const el = input.current;
    if (!el || link === undefined) return;
    const start = el.selectionStart;
    const next = link.slice(0, start) + token + link.slice(el.selectionEnd);
    patch({ qrLink: next });
    requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(start + token.length, start + token.length);
    });
  }
  return (
    <div className="qrSettings">
      <fieldset
        className="studioSwitch"
        aria-label={t("QR-Inhalt", "QR content")}
      >
        <button
          type="button"
          className="plain"
          aria-pressed={link === undefined}
          onClick={() => {
            if (link === undefined) return;
            previous.current = link;
            patch({ qrLink: undefined });
          }}
        >
          {t("Stufennummer", "Specimen number")}
        </button>
        <button
          type="button"
          className="plain"
          aria-pressed={link !== undefined}
          onClick={() => {
            if (link === undefined) patch({ qrLink: previous.current });
            requestAnimationFrame(() => input.current?.focus());
          }}
        >
          Link
        </button>
      </fieldset>
      {link !== undefined && (
        <>
          <label>
            {t("Webadresse", "Web address")}
            <textarea
              className="labelText"
              rows={3}
              ref={input}
              value={link}
              placeholder={t(
                "https://beispiel.de/{Nummer}",
                "https://example.com/{Number}",
              )}
              aria-invalid={!!link && !!issue}
              inputMode="url"
              autoCapitalize="off"
              autoCorrect="off"
              spellCheck={false}
              onFocus={() => {
                typing.current = Symbol();
              }}
              onChange={(e) =>
                patch({ qrLink: e.target.value }, typing.current)
              }
            />
          </label>
          <Button
            size="small"
            appearance="subtle"
            icon={<Add20Regular />}
            onClick={insertNumber}
          >
            {t("Nummer einfügen", "Insert number")}
          </Button>
          {!link ? (
            <small>
              {t(
                "Mit {Nummer} erhält jede Stufe ihren eigenen Link.",
                "Use {Number} for a unique link per specimen.",
              )}
            </small>
          ) : issue ? (
            <small role="alert">{issue}</small>
          ) : (
            !link.includes("{") && (
              <small>
                {t(
                  "Dieser Link gilt für alle Stufen.",
                  "All specimens will use this link.",
                )}
              </small>
            )
          )}
        </>
      )}
      {!issue &&
        target &&
        (target.issue ? (
          <small role="alert">{target.issue}</small>
        ) : (
          <div className="qrDestination">
            <strong>{t("Beim Scannen", "Scan result")}</strong>
            <output>{target.value}</output>
          </div>
        ))}
    </div>
  );
}
