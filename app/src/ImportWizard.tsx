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
  TableEdit24Regular,
  ClipboardCheckmark24Regular,
  Checkmark16Regular,
  ChevronRight16Regular,
  Image20Regular,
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

function Introduction() {
  return (
    <ol className="importIntro">
      <li>
        <DocumentTable24Regular />
        <div>
          <strong>{t("Tabelle auswählen", "Choose a spreadsheet")}</strong>
          <p>
            {t(
              "Excel (.xlsx), OpenDocument (.ods) oder CSV (.csv)",
              "Excel (.xlsx), OpenDocument (.ods) or CSV (.csv)",
            )}
          </p>
        </div>
      </li>
      <li>
        <TableEdit24Regular />
        <div>
          <strong>{t("Spalten zuordnen", "Map columns")}</strong>
          <p>
            {t(
              "Prüfe die Vorschläge und verbinde bei Bedarf mehrere Spalten zu einem Feld.",
              "Review the suggested fields and combine columns if needed.",
            )}
          </p>
        </div>
      </li>
      <li>
        <ClipboardCheckmark24Regular />
        <div>
          <strong>{t("Stufen prüfen", "Review specimens")}</strong>
          <p>
            {t(
              "Erst wenn du bestätigst, werden Stufen angelegt. Deine Datei bleibt unverändert.",
              "Specimens are added only after you confirm. Your file stays unchanged.",
            )}
          </p>
        </div>
      </li>
    </ol>
  );
}

function Steps({ step }: { step: number }) {
  const names = [
    t("Tabelle", "Spreadsheet"),
    t("Spalten", "Columns"),
    t("Prüfung", "Review"),
  ];
  return (
    <ol
      className="importSteps"
      aria-label={t("Importfortschritt", "Import progress")}
    >
      {names.map((name, i) => (
        <li key={name} aria-current={i === step ? "step" : undefined}>
          {i > 0 && <ChevronRight16Regular aria-hidden="true" />}
          {i < step && <Checkmark16Regular aria-hidden="true" />}
          {name}
        </li>
      ))}
    </ol>
  );
}

function dataCount(n: number) {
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
  const [sampleIndex, setSampleIndex] = useState(0);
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
    setSampleIndex(0);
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
    t("Import prüfen", "Review import"),
  ];
  const hasMineral = mapping?.columns.some((c) => c.target === "mineral");
  const csv = table?.csv;
  const mapped =
    mapping?.columns.filter((column) => column.target !== "skip").length ?? 0;
  const showPhotos = !!review?.specimens && !!review.links;
  const needChoice = step === 2 && showPhotos && !choice;
  const hint =
    step === 1 && !hasMineral
      ? t("Ordne dem Mineral eine Spalte zu.", "Choose a mineral column.")
      : needChoice
        ? t("Wähle eine Fotooption.", "Choose a photo option.")
        : step === 2 && needsFolder && !folder && review?.specimens
          ? t("Wähle einen Fotoordner.", "Choose a photo folder.")
          : "";
  return (
    <dialog
      ref={dialog}
      className="wizard confirm importWizard"
      data-view={!table ? "start" : ["file", "map", "review"][step]}
      aria-labelledby="importTitle"
      aria-describedby="importStep"
      onCancel={(event) => {
        event.preventDefault();
        if (!busy) void submit(true);
      }}
    >
      <div className="wizardHeader">
        <div>
          <h2
            id="importTitle"
            tabIndex={-1}
            ref={title}
            aria-describedby="importStep"
          >
            {steps[step]}
          </h2>
          <span id="importStep" className="importStepText">
            {t(`Schritt ${step + 1} von 3`, `Step ${step + 1} of 3`)}
          </span>
          {table && step > 0 && (
            <div className="importSource">
              <span
                title={
                  table.sheets.length > 1
                    ? table.name + " / " + table.sheets[table.sheet]
                    : table.name
                }
              >
                {table.name}
                {table.sheets.length > 1
                  ? " / " + table.sheets[table.sheet]
                  : ""}
              </span>
              {step === 1 && (
                <span aria-live="polite">
                  {table.columns.length === 1
                    ? mapped
                      ? t("1 Spalte zugeordnet", "1 column mapped")
                      : t("Keine Spalte zugeordnet", "No column mapped")
                    : t(
                        `${number(mapped)} von ${number(table.columns.length)} Spalten zugeordnet`,
                        `${number(mapped)} of ${number(table.columns.length)} columns mapped`,
                      )}
                </span>
              )}
            </div>
          )}
        </div>
        {table && <Steps step={step} />}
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
                <div>
                  <strong>{table.name}</strong>
                  <div className="importSource" aria-live="polite">
                    {table.count > table.preview.length
                      ? t(
                          `Erste ${number(table.preview.length)} von ${dataCount(table.count)}`,
                          `First ${number(table.preview.length)} of ${dataCount(table.count)}`,
                        )
                      : dataCount(table.count)}
                    {table.legacy && (
                      <span>{t("Bisheriges Format", "Original format")}</span>
                    )}
                  </div>
                </div>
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
            <Introduction />
          ))}
        {step === 1 && table && mapping && (
          <ImportColumns
            table={table}
            mapping={mapping}
            index={sampleIndex}
            selectRow={setSampleIndex}
            change={(next) => {
              setMapping(next);
              setChoice("");
              setReview(undefined);
              setError("");
            }}
          />
        )}
        {step === 2 && table && review && mapping && (
          <div
            className={showPhotos ? "reviewLayout withPhotos" : "reviewLayout"}
          >
            <ImportPreview
              review={review}
              mapping={mapping}
              table={table}
              edit={(index) => {
                setSampleIndex(index);
                setStep(1);
                setError("");
              }}
            />
            {review.specimens > 0 && (
              <section
                className={showPhotos ? "importAside" : "indexOnly"}
                aria-label={t("Fotos", "Photos")}
              >
                {showPhotos && (
                  <div className="importLinks">
                    <h2 id="import-links">
                      <Image20Regular />
                      {review.links === 1
                        ? t("1 Fotoverweis", "1 photo reference")
                        : t(
                            `${number(review.links)} Fotoverweise`,
                            `${number(review.links)} photo references`,
                          )}
                    </h2>

                    <RadioGroup
                      aria-labelledby="import-links"
                      value={choice}
                      required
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
                          <Button
                            size="small"
                            disabled={!!busy}
                            onClick={recheck}
                          >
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
              </section>
            )}
          </div>
        )}
      </div>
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
        {busy ? (
          <Spinner size="tiny" label={busy} />
        ) : (
          hint && <output className="importHint">{hint}</output>
        )}
        <div className="importContinue">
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
                disabledFocusable={!!busy}
                onClick={chooseTable}
              >
                {t("Datei auswählen …", "Choose file…")}
              </Button>
            ) : (
              <Button
                appearance="primary"
                disabled={
                  !!busy || headerChanged || !validHeader || !table.count
                }
                onClick={() => {
                  setError("");
                  setStep(1);
                }}
              >
                {t("Spalten zuordnen", "Map columns")}
              </Button>
            ))}
          {step === 1 && table && (
            <Button
              appearance="primary"
              disabled={!hasMineral || !!busy}
              onClick={check}
            >
              {table.count === 1
                ? t("1 Zeile prüfen", "Review 1 row")
                : t(
                    `${number(table.count)} Zeilen prüfen`,
                    `Review ${number(table.count)} rows`,
                  )}
            </Button>
          )}
          {step === 2 && review && (
            <Button
              appearance="primary"
              icon={<ArrowImport20Regular />}
              aria-describedby="importCount"
              disabled={!ready || !!busy}
              onClick={() => submit(false)}
            >
              {review.specimens
                ? t(
                    `${specimens(review.specimens)} importieren`,
                    `Import ${specimens(review.specimens)}`,
                  )
                : t("Importieren", "Import")}
            </Button>
          )}
        </div>
      </div>
    </dialog>
  );
}
