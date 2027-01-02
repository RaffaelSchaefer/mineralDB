import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import {
  Button,
  Checkbox,
  Field,
  Input,
  Radio,
  RadioGroup,
  Select,
  Slider,
  Spinner,
  Textarea,
} from "@fluentui/react-components";
import {
  ChevronLeft20Regular,
  ChevronRight20Regular,
  Save20Regular,
} from "@fluentui/react-icons";
import { number, request, useQuery, type Meta, type Notice } from "./api";
import { classificationHint } from "./factFields";
import {
  htmlCard,
  htmlFields,
  type HtmlField,
  type HtmlRow,
} from "./htmlFields";
import { locale, t } from "./i18n";
import "./wizard.css";
import "./htmlExport.css";

type Props = {
  ids: number[];
  meta: Meta;
  notify: Notice;
  close: () => void;
};

type Options = {
  title: string;
  description: string;
  style: "fluent" | "custom" | "plain";
  css: string;
  mode: "first" | "favorites" | "visible" | "none";
  resolution: number;
  quality: number;
};
type Summary = {
  photos: number;
  missing: number;
  without: number;
  redacted: boolean;
  embedded: number;
  linked: number;
  pageSize: number;
};

function size(bytes: number) {
  const mb = bytes >= 1_000_000;
  return (
    (bytes / (mb ? 1_000_000 : 1000)).toLocaleString(locale(), {
      maximumFractionDigits: 1,
    }) + (mb ? " MB" : " kB")
  );
}

function usePreparation(
  ids: number[],
  meta: Meta,
  fields: HtmlField[],
  options: Options | undefined,
) {
  const [progress, setProgress] = useState(0);
  const [ready, setReady] = useState<Summary & { token: string }>();
  const [error, setError] = useState("");
  useEffect(() => {
    if (!options) return;
    let live = true;
    let token: string | undefined;
    function discard() {
      if (token)
        void request("htmlExport", { step: "discard", token }).catch(() => {});
    }
    async function prepare(settings: Options) {
      const { style, css, ...content } = settings;
      token = await request<string>("htmlExport", {
        step: "begin",
        options: {
          ...content,
          style: style === "custom" ? { kind: style, css } : { kind: style },
          count: ids.length,
          facts: fields.some((f) => f.group === "facts"),
        },
      });
      if (!live) return discard();
      // Zwischen den Paketen lässt sich die Fotokonvertierung abbrechen.
      const chunk = settings.mode === "none" ? 300 : 16;
      const keys = fields.map((f) => f.key);
      for (let i = 0; live && i < ids.length; i += chunk) {
        const rows = await request<HtmlRow[]>("htmlExport", {
          step: "rows",
          ids: ids.slice(i, i + chunk),
          fields: keys,
        });
        if (!live) return;
        const summary = await request<Summary | null>("htmlExport", {
          step: "append",
          token,
          cards: rows.map((row) => htmlCard(row, meta, fields)),
        });
        if (!live) return;
        setProgress(i + rows.length);
        if (summary) setReady({ ...summary, token });
      }
    }
    prepare(options).catch((reason) => {
      if (live) setError(String(reason));
    });
    return () => {
      live = false;
      discard();
      setReady(undefined);
      setError("");
      setProgress(0);
    };
  }, [ids, meta, fields, options]);
  return { ready, progress, error };
}

function FieldSelection({
  fields,
  toggle,
}: {
  fields: HtmlField[];
  toggle: (key: string) => void;
}) {
  const groups = {
    basic: t("Grunddaten", "Specimen details"),
    facts: t("Kenndaten", "Mineral properties"),
    private: t("Private Angaben", "Private information"),
    custom: t("Eigene Felder", "Custom fields"),
  };
  const hint = classificationHint(
    fields.flatMap((f) => (f.group === "facts" && f.selected ? [f.key] : [])),
  );
  return Object.entries(groups).map(([group, label]) => {
    const choices = fields.filter((f) => f.group === group);
    if (!choices.length) return null;
    return (
      <fieldset key={group}>
        <legend>{label}</legend>
        <div className="htmlChecks">
          {choices.map((field) => (
            <Checkbox
              key={field.key}
              label={field.label}
              checked={field.selected}
              onChange={() => toggle(field.key)}
            />
          ))}
        </div>
        {group === "facts" && hint && <output>{hint}</output>}
      </fieldset>
    );
  });
}

function Photos({
  mode,
  change,
}: {
  mode: Options["mode"];
  change: (mode: Options["mode"]) => void;
}) {
  const choices = [
    [
      "first",
      t("Erstes Favoritenfoto je Stufe", "First favorite per specimen"),
      t(
        "Ohne Favoriten erscheint das erste sichtbare Foto.",
        "Falls back to the first visible photo if there is no favorite.",
      ),
    ],
    [
      "favorites",
      t("Alle Favoriten", "All favorites"),
      t(
        "Stufen ohne Favoriten erscheinen ohne Bild.",
        "Specimens without favorites appear without photos.",
      ),
    ],
    [
      "visible",
      t("Alle sichtbaren Fotos", "All visible photos"),
      t("Favoriten stehen an erster Stelle.", "Favorites appear first."),
    ],
    [
      "none",
      t("Keine Fotos", "No photos"),
      t("Die Galerie enthält nur Text.", "The gallery will contain text only."),
    ],
  ] as const;
  return (
    <>
      <p>
        {t(
          "Ausgeblendete Fotos bleiben immer ausgeschlossen, auch wenn sie in der App sichtbar sind.",
          "Hidden photos are always excluded, even when shown in the app.",
        )}
      </p>
      <RadioGroup
        className="htmlChoices"
        aria-label={t("Fotoauswahl", "Photo selection")}
        value={mode}
        onChange={(_, d) => change(d.value as Options["mode"])}
      >
        {choices.map(([value, name, hint]) => (
          <Radio
            key={value}
            value={value}
            label={
              <span>
                <strong>{name}</strong>
                <span>{hint}</span>
              </span>
            }
          />
        ))}
      </RadioGroup>
    </>
  );
}

const exampleCss = `body { margin: auto; padding: 1.5rem; max-width: 62rem;
  font: 1rem/1.5 system-ui; color: #263d39; background: #faf9f5;
  overflow-wrap: anywhere; }
h1, h2 { font-family: Georgia, serif; margin: .5rem 0; }
h1 { font-size: clamp(1.5rem, 7vw, 2rem); hyphens: auto; }
header p { display: inline; margin-right: 1rem; }
main { margin: 1.5rem 0; display: grid; gap: 1.5rem;
  grid-template-columns: repeat(auto-fit, minmax(min(16rem, 100%), 1fr)); }
article { display: flex; flex-direction: column; }
figure { order: -1; margin: 0; }
img { max-width: 100%; height: auto; }
.place { color: #20685c; margin: 0; }
dl div { display: flex; justify-content: space-between;
  padding: .3rem 0; border-top: 1px solid #c9d6d3; }
dd { margin-left: .5rem; text-align: right; }
small, footer { font: .875rem/1.5 system-ui; color: #52635f; }`;

function GalleryStyle({
  options,
  change,
  error,
}: {
  options: Options;
  change: (patch: Partial<Options>) => void;
  error?: string;
}) {
  const { style, css } = options;
  return (
    <fieldset className="htmlStyle">
      <legend id="htmlStyleLabel">{t("Gestaltung", "Gallery style")}</legend>
      <RadioGroup
        layout="horizontal"
        aria-labelledby="htmlStyleLabel"
        value={style}
        onChange={(_, d) => change({ style: d.value as Options["style"] })}
      >
        <Radio
          value="fluent"
          label={t("Fluent 2 (Standard)", "Fluent 2 (default)")}
        />
        <Radio value="custom" label={t("Eigenes CSS", "Custom CSS")} />
        <Radio
          value="plain"
          label={t("Nur HTML (ohne CSS)", "Plain HTML (no CSS)")}
        />
      </RadioGroup>
      {style === "custom" && (
        <Field
          label={t("CSS für die Galerie", "Gallery CSS")}
          hint={t(
            "Bearbeite das Beispiel oder füge dein CSS ein. Es ersetzt Fluent 2 in der HTML-Datei. Importe, url() und lokale Dateipfade sind gesperrt.",
            "Edit the example or paste your CSS. It replaces Fluent 2 in the HTML file. Imports, url() and local file paths are blocked.",
          )}
          validationMessage={error}
        >
          <Textarea
            value={css}
            resize="vertical"
            rows={10}
            spellCheck={false}
            autoCapitalize="off"
            autoCorrect="off"
            onChange={(_, d) => change({ css: d.value })}
          />
        </Field>
      )}
      {style === "plain" && (
        <p>
          {t(
            "Feldnamen und Werte stehen nebeneinander in einer Tabelle ohne CSS.",
            "Field names and values appear side by side in a table without CSS.",
          )}
          {options.mode !== "none" &&
            t(
              " Fotos erscheinen in der exportierten Größe und können breiter als der Bildschirm sein.",
              " Photos appear at their exported size and may be wider than the screen.",
            )}
        </p>
      )}
    </fieldset>
  );
}

function Format({
  embedded,
  setEmbedded,
  summary,
  disabled,
}: {
  embedded: boolean;
  setEmbedded: (value: boolean) => void;
  summary?: Summary;
  disabled: boolean;
}) {
  return (
    <RadioGroup
      className="htmlChoices"
      aria-label={t("Einbindung", "Image storage")}
      disabled={disabled}
      value={embedded ? "embedded" : "linked"}
      onChange={(_, d) => setEmbedded(d.value === "embedded")}
    >
      <Radio
        value="embedded"
        label={
          <span>
            <strong>
              {t("Eine HTML-Datei", "Single HTML file")}
              {summary && " · " + size(summary.embedded)}
            </strong>
            {!summary && (
              <span>
                {t(
                  "Alle Fotos als Base64 einbetten.",
                  "Embed all photos as Base64.",
                )}
              </span>
            )}
          </span>
        }
      />
      <Radio
        value="linked"
        label={
          <span>
            <strong>
              {t("HTML mit Bildordner", "HTML with image folder")}
              {summary && " · " + size(summary.linked)}
            </strong>
            {!summary && (
              <span>
                {t(
                  "Bildkopien relativ verlinken. Den neuen Ordner immer mit der HTML-Datei kopieren.",
                  "Use relative links to image copies. Always copy the new folder together with the HTML file.",
                )}
              </span>
            )}
          </span>
        }
      />
    </RadioGroup>
  );
}

export default function HtmlExport({ ids, meta, close, notify }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const [step, setStep] = useState(0);
  const [fields, setFields] = useState(() => htmlFields(meta));
  const selected = useMemo(() => fields.filter((f) => f.selected), [fields]);
  const personal = selected.filter(
    (f) => f.group === "private" || f.group === "custom",
  );
  const [options, setOptions] = useState<Options>({
    title: t("Mein Mineralienkabinett", "My mineral cabinet"),
    description: "",
    style: "fluent",
    css: exampleCss,
    mode: "first",
    resolution: 1600,
    quality: 85,
  });
  const change = (patch: Partial<Options>) =>
    setOptions((prev) => ({ ...prev, ...patch }));
  const [embedded, setEmbedded] = useState(true);
  const [offset, setOffset] = useState(0);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState("");
  const editingCss = step === 2 && options.style === "custom";
  const cssCheck = useQuery<boolean>(
    "htmlExport",
    editingCss ? { step: "checkCss", css: options.css } : null,
    0,
    180,
  );
  const { ready, progress, error } = usePreparation(
    ids,
    meta,
    selected,
    step === 3 ? options : undefined,
  );
  const preview = useQuery<string>(
    "htmlExport",
    ready
      ? {
          step: "preview",
          token: ready.token,
          offset,
          dark: document.documentElement.style.colorScheme === "dark",
        }
      : null,
  );
  const problem = error || preview.error || saveError;
  const noPhotos = options.mode === "none";
  const warnings = [];
  if (ready?.missing) {
    warnings.push(
      t(
        `Fehlende, zu große oder unlesbare Fotos werden ausgelassen (${number(ready.missing)}).`,
        `Missing, oversized or unreadable photos will be skipped (${number(ready.missing)}).`,
      ),
    );
  }
  if (ready?.redacted)
    warnings.push(
      t(
        "Zeilen mit möglichen Dateipfaden wurden entfernt.",
        "Lines containing possible file paths were removed.",
      ),
    );
  if (personal.length)
    warnings.push(
      t(
        "Diese privaten Angaben werden öffentlich",
        "These private details will be public",
      ) +
        " · " +
        personal.map((f) => f.label).join(", "),
    );
  const steps = [
    t("Inhalt auswählen", "Choose content"),
    t("Fotos auswählen", "Choose photos"),
    t("Gestaltung und Bildformat", "Gallery style and image settings"),
    t("Prüfen und speichern", "Review and save"),
  ];
  useLayoutEffect(() => {
    const el = dialog.current!;
    el.showModal();
    return () => el.close();
  }, []);
  useLayoutEffect(() => {
    heading.current?.focus();
  }, [step]);
  function next(target: number) {
    setOffset(0);
    setSaveError("");
    setStep(target);
  }
  async function save() {
    if (!ready || !preview.data || saving) return;
    setSaving(true);
    setSaveError("");
    try {
      const result = await request<{
        path: string;
        folder: string | null;
      } | null>("htmlExport", {
        step: "save",
        token: ready.token,
        embedded: noPhotos || embedded,
      });
      if (!result) return;
      const { path, folder } = result;
      notify(
        t(`Webgalerie gespeichert in ${path}`, `Web gallery saved to ${path}`) +
          (folder
            ? t(
                ` · Bildordner „${folder}“ mitkopieren.`,
                ` · Include the “${folder}” folder when copying.`,
              )
            : ""),
      );
      close();
    } catch (reason) {
      setSaveError(String(reason));
    } finally {
      setSaving(false);
    }
  }

  return (
    <dialog
      className={
        "confirm wizard htmlExport" + (step === 3 ? " htmlReview" : "")
      }
      ref={dialog}
      aria-labelledby="htmlTitle"
      aria-describedby="htmlCount"
      onCancel={(event) => (saving ? event.preventDefault() : close())}
    >
      <div className="wizardHeader">
        <div>
          <span>
            {t("HTML-Export", "HTML export")} · {t("Schritt", "Step")}{" "}
            {step + 1} {t("von", "of")} 4
          </span>
          <h2 id="htmlTitle" ref={heading} tabIndex={-1}>
            {steps[step]}
          </h2>
        </div>
        <strong id="htmlCount">
          {number(ids.length)}{" "}
          {ids.length === 1 ? t("Stufe", "specimen") : t("Stufen", "specimens")}
        </strong>
      </div>
      {step === 0 && (
        <div className="htmlBody scroll">
          <Field label={t("Titel", "Title")}>
            <Input
              value={options.title}
              onChange={(_, d) => change({ title: d.value })}
            />
          </Field>
          <Field label={t("Beschreibung", "Description")}>
            <Textarea
              resize="vertical"
              value={options.description}
              onChange={(_, d) => change({ description: d.value })}
            />
          </Field>
          <p>
            {t(
              "Jedes gewählte Feld ist in der Galerie öffentlich. Leere Werte entfallen.",
              "Each selected field is public in the gallery. Empty values are omitted.",
            )}
          </p>
          <FieldSelection
            fields={fields}
            toggle={(key) =>
              setFields(
                fields.map((f) =>
                  f.key === key ? { ...f, selected: !f.selected } : f,
                ),
              )
            }
          />
        </div>
      )}
      {step === 1 && (
        <div className="htmlBody scroll">
          <Photos mode={options.mode} change={(mode) => change({ mode })} />
        </div>
      )}
      {step === 2 && (
        <div className="htmlBody scroll">
          <GalleryStyle
            options={options}
            change={change}
            error={cssCheck.error}
          />
          {noPhotos ? (
            <p>
              {t(
                "Ohne Fotos wird die Galerie als einzelne HTML-Datei gespeichert.",
                "Without photos the gallery is saved as a single HTML file.",
              )}
            </p>
          ) : (
            <>
              <div className="htmlQuality">
                <Field label={t("Längste Bildseite", "Longest edge")}>
                  <Select
                    value={options.resolution}
                    onChange={(_, d) => change({ resolution: Number(d.value) })}
                  >
                    {[480, 800, 1200, 1600, 2048, 2560, 3840].map((value) => (
                      <option key={value} value={value}>
                        {number(value)} px
                      </option>
                    ))}
                  </Select>
                </Field>
                <Field
                  label={
                    t("JPEG-Qualität", "JPEG quality") +
                    " · " +
                    options.quality +
                    " %"
                  }
                >
                  <Slider
                    min={40}
                    max={100}
                    value={options.quality}
                    onChange={(_, d) => change({ quality: d.value })}
                  />
                </Field>
              </div>
              <p>
                {t(
                  "Die Originale bleiben unverändert. Wir vergrößern kleine Fotos nicht und entfernen Metadaten wie GPS-Positionen.",
                  "Originals stay unchanged. Small photos are never enlarged. Metadata such as GPS locations is removed.",
                )}
              </p>
              <Format
                embedded={embedded}
                setEmbedded={setEmbedded}
                disabled={false}
              />
              <p>
                {t(
                  "Die Vorschau zeigt den Speicherbedarf beider Varianten.",
                  "The preview estimates the size of both options.",
                )}
              </p>
            </>
          )}
        </div>
      )}
      {step === 3 && ready && warnings.length > 0 && (
        <div id="htmlWarnings" className="htmlWarnings" role="alert">
          {warnings.map((text) => (
            <div key={text}>{text}</div>
          ))}
        </div>
      )}
      {step === 3 &&
        (ready ? (
          <div className="htmlPanels">
            <div className="htmlNotes scroll">
              <strong>{t("Geschätzte Größe", "Estimated size")}</strong>
              {noPhotos ? (
                <p>HTML · {size(ready.embedded)}</p>
              ) : (
                <Format
                  embedded={embedded}
                  setEmbedded={setEmbedded}
                  summary={ready}
                  disabled={saving}
                />
              )}
              {!noPhotos && (
                <p>
                  {number(ready.photos)}{" "}
                  {ready.photos === 1
                    ? t("Foto", "photo")
                    : t("Fotos", "photos")}
                  {ready.without > 0 &&
                    " · " +
                      number(ready.without) +
                      " " +
                      (ready.without === 1
                        ? t("Stufe ohne Foto", "specimen without photos")
                        : t("Stufen ohne Foto", "specimens without photos"))}
                </p>
              )}
              {!embedded && ready.photos > 0 && (
                <p>
                  {t(
                    "Kopiere den neuen Bildordner immer zusammen mit der HTML-Datei.",
                    "Always copy the new image folder together with the HTML file.",
                  )}
                </p>
              )}
              <p>
                {t(
                  "Prüfe auch Freitext und sichtbare Bildinhalte vor dem Teilen.",
                  "Also check free text and visible photo content before sharing.",
                )}
              </p>
            </div>
            <div className="htmlPreview">
              <div className="tools">
                <strong>{t("Vorschau", "Preview")}</strong>
                {ids.length > ready.pageSize && (
                  <>
                    <Button
                      appearance="subtle"
                      disabled={saving || !offset}
                      aria-label={t("Vorherige Seite", "Previous page")}
                      icon={<ChevronLeft20Regular />}
                      onClick={() => setOffset(offset - ready.pageSize)}
                    />
                    <span aria-live="polite">
                      {number(offset + 1)}–
                      {number(Math.min(offset + ready.pageSize, ids.length))} /{" "}
                      {number(ids.length)}
                    </span>
                    <Button
                      appearance="subtle"
                      disabled={saving || offset + ready.pageSize >= ids.length}
                      aria-label={t("Nächste Seite", "Next page")}
                      icon={<ChevronRight20Regular />}
                      onClick={() => setOffset(offset + ready.pageSize)}
                    />
                  </>
                )}
              </div>
              {preview.data ? (
                <iframe
                  key={offset}
                  sandbox=""
                  title={t("Vorschau der Webgalerie", "Web gallery preview")}
                  srcDoc={preview.data}
                />
              ) : (
                !preview.error && <Spinner />
              )}
            </div>
          </div>
        ) : (
          !error && (
            <div className="htmlBody">
              <Spinner
                label={
                  t("Vorschau wird erstellt …", "Preparing preview…") +
                  " " +
                  number(progress) +
                  " / " +
                  number(ids.length)
                }
              />
            </div>
          )
        ))}
      {problem && (
        <div className="wizardError" role="alert">
          {problem}
        </div>
      )}
      <div className="tools wizardActions">
        <Button disabled={saving} appearance="subtle" onClick={close}>
          {t("Abbrechen", "Cancel")}
        </Button>
        {step > 0 && (
          <Button disabled={saving} onClick={() => next(step - 1)}>
            {t("Zurück", "Back")}
          </Button>
        )}
        {step < 3 ? (
          <Button
            appearance="primary"
            disabled={editingCss && !cssCheck.data}
            onClick={() => next(step + 1)}
          >
            {t("Weiter", "Next")}
          </Button>
        ) : (
          <Button
            appearance="primary"
            disabled={!preview.data || saving}
            aria-describedby={
              ready && warnings.length ? "htmlWarnings" : undefined
            }
            icon={saving ? <Spinner size="tiny" /> : <Save20Regular />}
            onClick={save}
          >
            {t("Speichern …", "Save…")}
          </Button>
        )}
      </div>
    </dialog>
  );
}
