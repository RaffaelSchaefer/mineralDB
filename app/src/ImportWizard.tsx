import { t, localizeError } from "./i18n";
import {
  useEffect,
  useEffectEvent,
  useLayoutEffect,
  useReducer,
  useRef,
  useState,
} from "react";
import {
  Button,
  Checkbox,
  Field,
  Input,
  Select,
  Radio,
  RadioGroup,
  Spinner,
} from "@fluentui/react-components";
import {
  CheckmarkCircle20Filled,
  Warning20Regular,
  DocumentTable24Regular,
  ArrowImport20Regular,
  Folder24Regular,
} from "@fluentui/react-icons";
import { number, rawRequest, useQuery } from "./api";
import {
  suggestions,
  type Table,
  type Review,
  type Mapping,
  type Csv,
} from "./importMapping";
import { ImportColumns } from "./ImportColumns";
import { SheetPreview, ImportPreview } from "./ImportPreview";
import "./wizard.css";
import "./importWizard.css";

type PhotoStats = { photos: number; missing: number; unsupported: number };
type Imported = PhotoStats & {
  specimens: number;
  links: number;
  folderError: boolean;
  index?: { added: number; ambiguous: number; unknown: number };
  indexError?: string;
};

function specimens(n: number) {
  return `${number(n)} ${n === 1 ? t("Stufe", "specimen") : t("Stufen", "specimens")}`;
}

function stepCount(step: number, table: Table, review?: Review) {
  if (step === 2 && review) return specimens(review.specimens);
  if (step === 1) {
    const n = table.columns.length;
    return n === 1
      ? t("1 Spalte", "1 column")
      : t(number(n) + " Spalten", number(n) + " columns");
  }
  if (table.legacy) return t("Bisheriges Format", "Original format");
  const n = table.count;
  return n === 1
    ? t("1 Datenzeile", "1 data row")
    : t(number(n) + " Datenzeilen", number(n) + " data rows");
}

function skipped({ missing, unsupported }: PhotoStats) {
  return [
    missing > 0 &&
      `${number(missing)} ${missing === 1 ? t("Datei fehlt", "file missing") : t("Dateien fehlen", "files missing")}.`,
    unsupported > 0 &&
      `${number(unsupported)} ${t(unsupported === 1 ? "Datei hat ein nicht unterstütztes Format." : "Dateien haben ein nicht unterstütztes Format.", unsupported === 1 ? "file has an unsupported format." : "files have an unsupported format.")}`,
  ]
    .filter(Boolean)
    .join(" ");
}

function photoPreview(
  { photos }: PhotoStats,
  links: number,
  indexPhotos: boolean,
) {
  if (!photos)
    return indexPhotos
      ? t(
          "Keine Fotos über die Tabelle gefunden. Der Fotoindex läuft nach dem Import.",
          "No linked photos found. The photo index will run after import.",
        )
      : t(
          "Keine Fotos gefunden. Prüfe den Ordner oder überspringe die Fotoverweise.",
          "No photos found. Check the folder or skip the photo references.",
        );
  if (links === 1)
    return t("Verknüpftes Foto gefunden.", "Linked photo found.");
  return t(
    `${number(photos)} von ${number(links)} Fotos gefunden.`,
    `Found ${number(photos)} of ${number(links)} linked photos.`,
  );
}

function summary(result: Imported, linkPhotos: boolean) {
  const parts = [
    `${specimens(result.specimens)} ${t("importiert.", "imported.")}`,
  ];
  if (linkPhotos) {
    parts.push(
      `${number(result.photos)} ${result.photos === 1 ? t("Foto", "photo") : t("Fotos", "photos")} ${t("über die Tabelle verknüpft.", "linked from the spreadsheet.")}`,
      skipped(result),
    );
  } else if (result.links) {
    parts.push(
      t(
        "Fotopfade der Tabelle übersprungen.",
        "Skipped the photo paths in the spreadsheet.",
      ),
    );
  }
  if (result.index) {
    const { added, ambiguous, unknown } = result.index;
    parts.push(
      t(
        `Fotoindex mit ${number(added)} ${added === 1 ? "neuer Verknüpfung" : "neuen Verknüpfungen"}.`,
        `Photo index created ${number(added)} new ${added === 1 ? "link" : "links"}.`,
      ),
    );
    const open = ambiguous + unknown;
    if (open)
      parts.push(
        `${number(open)} ${open === 1 ? t("Foto", "photo") : t("Fotos", "photos")} ${t("ohne Zuordnung. Die Liste findest du unter „Einstellungen → Fotos“.", "unmatched. See the list in Settings → Photos.")}`,
      );
  }
  if (result.indexError)
    parts.push(
      t(
        `Der Fotoindex konnte nicht erstellt werden. ${result.indexError} Versuche es unter „Einstellungen → Fotos“ erneut.`,
        `Could not create the photo index. ${localizeError(result.indexError)} Try again in Settings → Photos.`,
      ),
    );
  if (result.folderError)
    parts.push(
      t(
        "Der Fotoordner konnte nicht gespeichert werden. Wähle ihn unter „Einstellungen → Fotos“ erneut aus.",
        "Could not save the photo folder. Select it again in Settings → Photos.",
      ),
    );
  return parts.filter(Boolean).join(" ");
}

type Props = {
  savedFolder: string | null;
  finish: (summary?: string, warning?: boolean) => void;
};

export default function ImportWizard({ savedFolder, finish }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const title = useRef<HTMLHeadingElement>(null);
  const [step, setStep] = useState(0);
  const [header, setHeader] = useState("");
  const [mapping, setMapping] = useState<Mapping>();
  const [review, setReview] = useState<Review>();
  const [table, setTable] = useState<Table>();
  const [folder, setFolder] = useState(savedFolder);
  const [choice, setChoice] = useState("");
  const [indexPhotos, setIndexPhotos] = useState(false);
  const [busy, working] = useState("");
  const [error, setError] = useState("");
  const [revision, recheck] = useReducer((current: number) => current + 1, 0);
  const relocate = choice === "moved";
  const linkPhotos = choice === "original" || relocate;
  const needsFolder = relocate || indexPhotos;
  const previewPaths =
    step === 2 && !!review?.links && linkPhotos && (!relocate || !!folder);
  const preview = useQuery<PhotoStats>(
    "previewImport",
    previewPaths ? { folder: relocate ? folder : null } : null,
    revision,
  );
  const ready =
    review?.specimens &&
    (!needsFolder || folder) &&
    (!review.links ||
      choice === "skip" ||
      (linkPhotos && preview.data && (preview.data.photos > 0 || indexPhotos)));

  useLayoutEffect(() => {
    const el = dialog.current!;
    el.showModal();
    return () => el.close();
  }, []);
  useLayoutEffect(() => {
    title.current?.focus();
  }, [step, table?.name]);

  function load(file: Table) {
    setTable(file);
    setHeader(String(file.header));
    setMapping(suggestions(file));
    setReview(undefined);
    setChoice("");
    setError("");
  }
  async function chooseTable() {
    working(t("Tabelle wird gelesen …", "Reading spreadsheet…"));
    try {
      const file = await rawRequest<Table | null>("chooseTable");
      if (!file) return;
      load(file);
      setIndexPhotos(false);
      setFolder(savedFolder);
    } catch (e) {
      setError(String(e));
    } finally {
      working("");
    }
  }

  async function configure(sheet: number, row: number | null, csv: Csv | null) {
    working(t("Vorschau wird erstellt …", "Preparing preview…"));
    try {
      load(
        await rawRequest<Table>("configureTable", { sheet, header: row, csv }),
      );
    } catch (e) {
      setHeader(String(table?.header));
      setError(String(e));
    } finally {
      working("");
    }
  }
  const headerChanged = !!table && Number(header) !== table.header;
  const validHeader =
    !!table &&
    Number.isInteger(Number(header)) &&
    Number(header) > 0 &&
    Number(header) <= table.last;
  const refreshHeader = useEffectEvent(configure);
  useEffect(() => {
    if (!table || !headerChanged || !validHeader || busy) return;
    const timer = setTimeout(
      () => void refreshHeader(table.sheet, Number(header), table.csv),
      250,
    );
    return () => clearTimeout(timer);
  }, [table, header, headerChanged, validHeader, busy]);

  async function check() {
    working(t("Alle Zeilen werden geprüft …", "Checking all rows…"));
    setError("");
    try {
      const checked = await rawRequest<Review>("checkTable", { mapping });
      setReview(checked);
      recheck();
      setStep(2);
    } catch (e) {
      setError(String(e));
    } finally {
      working("");
    }
  }

  async function chooseFolder() {
    working(t("Fotoordner auswählen …", "Choosing photo folder…"));
    try {
      const selected = await rawRequest<string | null>("chooseImportFolder");
      if (!selected) return;
      setFolder(selected);
      setError("");
      if (relocate) recheck();
    } catch (e) {
      setError(String(e));
    } finally {
      working("");
    }
  }

  async function submit(cancel: boolean) {
    if (busy || (!cancel && !ready)) return;
    working(
      cancel
        ? t("Sammlung wird geöffnet …", "Opening collection…")
        : indexPhotos
          ? t("Import und Fotoindex laufen …", "Importing and matching photos…")
          : t("Sammlung wird importiert …", "Importing collection…"),
    );
    setError("");
    try {
      if (cancel) {
        await rawRequest("dismissImport");
        finish();
      } else {
        const result = await rawRequest<Imported>("import", {
          folder: needsFolder ? folder : null,
          linkPhotos,
          relocate,
          indexPhotos,
        });
        finish(
          summary(result, linkPhotos),
          result.folderError || !!result.indexError,
        );
      }
    } catch (e) {
      setError(String(e));
      if (!cancel && linkPhotos) recheck();
    } finally {
      working("");
    }
  }

  const folderPicker = (
    <div className="importFolder">
      <div className="importFile">
        <Folder24Regular />
        <div className="path" aria-live="polite">
          {folder && folder !== savedFolder && (
            <strong>
              {t("Neuer Fotoordner", "New photo folder")}
              <br />
            </strong>
          )}
          {folder ||
            t("Kein Fotoordner ausgewählt", "No photo folder selected")}
        </div>
        <Button disabledFocusable={!!busy} onClick={chooseFolder}>
          {folder
            ? t("Ordner ändern …", "Change folder…")
            : t("Ordner auswählen …", "Choose folder…")}
        </Button>
      </div>
    </div>
  );

  const steps = [
    table
      ? t("Tabellenvorschau", "Spreadsheet preview")
      : t("Sammlung importieren", "Import collection"),
    t("Spalten zuordnen", "Map columns"),
    t("Prüfen und importieren", "Review and import"),
  ];
  const hasMineral = mapping?.columns.some((c) => c.target === "mineral");
  const csv = table?.csv;
  return (
    <dialog
      ref={dialog}
      className="wizard confirm importWizard"
      aria-labelledby="importTitle"
      aria-describedby="importStep"
      onCancel={(event) => {
        event.preventDefault();
        if (!busy) void submit(true);
      }}
    >
      <div className="wizardHeader">
        <div>
          <span id="importStep">
            {t("Import", "Import")} · {t("Schritt", "Step")} {step + 1}{" "}
            {t("von", "of")} 3
          </span>
          <h2 id="importTitle" tabIndex={-1} ref={title}>
            {steps[step]}
          </h2>
        </div>
        {table && (
          <strong aria-live="polite">{stepCount(step, table, review)}</strong>
        )}
      </div>
      <div
        className="importBody scroll"
        key={step}
        inert={step === 1 && !!busy}
      >
        {step === 0 &&
          (table ? (
            <>
              <div className="importFile">
                <DocumentTable24Regular />
                <strong>{table.name}</strong>
                <Button disabledFocusable={!!busy} onClick={chooseTable}>
                  {t("Datei ändern …", "Change file…")}
                </Button>
              </div>
              <div className="importControls">
                {table.sheets.length > 1 && (
                  <Field label={t("Tabellenblatt", "Worksheet")}>
                    <Select
                      value={table.sheet}
                      disabled={!!busy}
                      onChange={(_, d) =>
                        void configure(Number(d.value), null, null)
                      }
                    >
                      {table.sheets.map((sheet, i) => (
                        <option key={i} value={i}>
                          {sheet}
                        </option>
                      ))}
                    </Select>
                  </Field>
                )}
                {csv && (
                  <>
                    <Field label={t("Spaltentrenner", "Delimiter")}>
                      <Select
                        value={csv.delimiter}
                        disabled={!!busy}
                        onChange={(_, d) =>
                          void configure(table.sheet, table.header, {
                            ...csv,
                            delimiter: d.value,
                          })
                        }
                      >
                        <option value=";">
                          {t("Semikolon (;)", "Semicolon (;)")}
                        </option>
                        <option value=",">{t("Komma (,)", "Comma (,)")}</option>
                        <option value={"\t"}>{t("Tabulator", "Tab")}</option>
                        <option value="|">
                          {t("Senkrechter Strich (|)", "Pipe (|)")}
                        </option>
                      </Select>
                    </Field>
                    <Field label={t("Zeichenkodierung", "Encoding")}>
                      <Select
                        value={csv.encoding}
                        disabled={!!busy}
                        onChange={(_, d) =>
                          void configure(table.sheet, table.header, {
                            ...csv,
                            encoding: d.value,
                          })
                        }
                      >
                        <option value="utf-8">UTF-8</option>
                        <option value="windows-1252">Windows-1252</option>
                      </Select>
                    </Field>
                  </>
                )}
                {!!table.last && (
                  <Field
                    label={t("Überschriften in Zeile", "Header row")}
                    validationMessage={
                      !validHeader
                        ? t(
                            "Wähle eine Zeile von 1 bis " +
                              number(table.last) +
                              ".",
                            "Choose a row from 1 to " +
                              number(table.last) +
                              ".",
                          )
                        : !headerChanged && !table.columns.length
                          ? t("Diese Zeile ist leer.", "This row is empty.")
                          : undefined
                    }
                  >
                    <Input
                      type="number"
                      min={1}
                      max={table.last}
                      value={header}
                      readOnly={!!busy}
                      onChange={(_, d) => setHeader(d.value)}
                    />
                  </Field>
                )}
              </div>
              {!headerChanged &&
                (table.columns.length > 0 ? (
                  <SheetPreview table={table} />
                ) : null)}
              {!headerChanged && !table.count && (
                <output>
                  {!table.last
                    ? t("Dieses Blatt ist leer.", "This worksheet is empty.")
                    : table.columns.length
                      ? t(
                          "Unter dieser Zeile stehen keine Daten.",
                          "There is no data below this row.",
                        )
                      : ""}
                </output>
              )}
            </>
          ) : (
            <span>
              {t("Excel (.xlsx), ODS oder CSV", "Excel (.xlsx), ODS or CSV")}
            </span>
          ))}
        {step === 1 && table && mapping && (
          <ImportColumns
            table={table}
            mapping={mapping}
            change={(next) => {
              setMapping(next);
              setChoice("");
              setReview(undefined);
              setError("");
            }}
          />
        )}
        {step === 2 && review && mapping && (
          <>
            <ImportPreview review={review} mapping={mapping} />
            {review.links > 0 && (
              <div className="importLinks">
                <h2 id="import-links">
                  {t(
                    "Fotoverweise aus der Tabelle",
                    "Photo references in the spreadsheet",
                  )}
                </h2>

                <RadioGroup
                  aria-labelledby="import-links"
                  value={choice}
                  disabled={!!busy}
                  onChange={(_, data) => {
                    setChoice(data.value);
                    setError("");
                    recheck();
                  }}
                >
                  <Radio
                    value="original"
                    label={t(
                      "Pfade aus der Tabelle verwenden",
                      "Use the paths in the spreadsheet",
                    )}
                  />
                  <Radio
                    value="moved"
                    label={t(
                      "Verschobenen Fotoordner verwenden",
                      "Use a relocated photo folder",
                    )}
                  />
                  <Radio
                    value="skip"
                    label={t(
                      "Fotoverweise überspringen",
                      "Skip photo references",
                    )}
                  />
                </RadioGroup>
                {relocate && (
                  <div className="importRelocate">{folderPicker}</div>
                )}
                {previewPaths && (
                  <div className="importPreview" aria-live="polite">
                    {preview.data ? (
                      <>
                        {preview.data.photos === review.links ? (
                          <CheckmarkCircle20Filled />
                        ) : (
                          <Warning20Regular className="importWarning" />
                        )}
                        <div>
                          {photoPreview(
                            preview.data,
                            review.links,
                            indexPhotos,
                          )}{" "}
                          {skipped(preview.data)}
                        </div>
                      </>
                    ) : preview.error ? (
                      <div role="alert">{preview.error}</div>
                    ) : (
                      <Spinner
                        size="tiny"
                        label={t(
                          "Fotopfade werden geprüft …",
                          "Checking photo paths…",
                        )}
                      />
                    )}
                    {(preview.error || !!preview.data?.missing) && (
                      <Button size="small" disabled={!!busy} onClick={recheck}>
                        {t("Erneut prüfen", "Check again")}
                      </Button>
                    )}
                  </div>
                )}
              </div>
            )}

            <div className="importIndex">
              <Checkbox
                label={t(
                  "Fotos über Dateinamen zuordnen (optional)",
                  "Match photos by file name (optional)",
                )}

                checked={indexPhotos}
                disabled={!!busy}
                onChange={(_, data) => {
                  setIndexPhotos(!!data.checked);
                  setError("");
                }}
              />

              {indexPhotos && !relocate && folderPicker}
            </div>
          </>
        )}
      </div>
      {step === 1 && !hasMineral && (
        <output className="wizardError">
          {t("Wähle eine Spalte für das Mineral.", "Choose a mineral column.")}
        </output>
      )}
      {error && (
        <div className="wizardError" role="alert">
          {localizeError(error)}
        </div>
      )}
      <div className="wizardActions tools">
        <Button
          appearance="subtle"
          disabledFocusable={!!busy}
          onClick={() => submit(true)}
        >
          {t("Abbrechen", "Cancel")}
        </Button>
        {busy && <Spinner size="tiny" label={busy} />}
        {step > 0 && (
          <Button
            disabled={!!busy}
            onClick={() => {
              setError("");
              setStep(step - 1);
            }}
          >
            {t("Zurück", "Back")}
          </Button>
        )}
        {step === 0 &&
          (!table ? (
            <Button
              appearance="primary"
              icon={<DocumentTable24Regular />}
              disabledFocusable={!!busy}
              onClick={chooseTable}
            >
              {t("Datei auswählen …", "Choose file…")}
            </Button>
          ) : (
            <Button
              appearance="primary"
              disabled={!!busy || headerChanged || !validHeader || !table.count}
              onClick={() => {
                setError("");
                setStep(1);
              }}
            >
              {t("Weiter", "Next")}
            </Button>
          ))}
        {step === 1 && (
          <Button
            appearance="primary"
            disabled={!hasMineral || !!busy}
            onClick={check}
          >
            {t("Prüfen", "Review")}
          </Button>
        )}
        {step === 2 && (
          <Button
            appearance="primary"
            icon={<ArrowImport20Regular />}
            aria-describedby="importWarnings"
            disabled={!ready || !!busy}
            onClick={() => submit(false)}
          >
            {t("Sammlung importieren", "Import collection")}
          </Button>
        )}
      </div>
    </dialog>
  );
}
