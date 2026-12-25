import { t, localizeError, type Language } from "./i18n";
import LanguagePicker from "./LanguagePicker";
import { useReducer, useState } from "react";
import {
  Button,
  Checkbox,
  MessageBar,
  MessageBarBody,
  Radio,
  RadioGroup,
  Spinner,
} from "@fluentui/react-components";
import {
  CheckmarkCircle20Filled,
  Dismiss20Regular,
  DocumentTable24Regular,
  Folder24Regular,
} from "@fluentui/react-icons";
import { number, rawRequest, useQuery } from "./api";
import "./onboarding.css";

type Table = { name: string; specimens: number; links: number };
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
  firstRun: boolean;
  language: Language;
  changeLanguage: (language: Language) => void;
  savedFolder: string | null;
  finish: (summary?: string, warning?: boolean) => void;
};

export default function Onboarding({
  firstRun,
  savedFolder,
  finish,
  language,
  changeLanguage,
}: Props) {
  const [table, setTable] = useState<Table>();
  const [folder, setFolder] = useState(savedFolder);
  const [choice, setChoice] = useState("");
  const [relocate, setRelocate] = useState(false);
  const [busy, working] = useState("");
  const [tableError, setTableError] = useState("");
  const [error, setError] = useState("");
  const [revision, recheck] = useReducer((current: number) => current + 1, 0);
  const linkPhotos = choice === "yes";
  const preview = useQuery<PhotoStats>(
    "previewImport",
    linkPhotos ? { folder: relocate ? folder : null } : null,
    revision,
  );
  const ready =
    table &&
    (!table.links ||
      choice === "no" ||
      (linkPhotos && preview.data && (preview.data.photos > 0 || !!folder)));

  async function chooseTable() {
    working(t("Tabelle wird geprüft …", "Checking spreadsheet…"));
    try {
      const file = await rawRequest<Table | null>("chooseTable");
      if (!file) return;
      setTable(file);
      setTableError("");
      setChoice("");
      setRelocate(false);
      setError("");
    } catch (e) {
      setTable(undefined);
      setChoice("");
      setTableError(String(e));
      setError("");
    } finally {
      working("");
    }
  }

  function changeFolder(path: string | null) {
    setFolder(path);
    if (!path) setRelocate(false);
    setError("");
    if (relocate) recheck();
  }

  async function chooseFolder() {
    working(t("Fotoordner auswählen …", "Choosing photo folder…"));
    try {
      const selected = await rawRequest<string | null>("chooseImportFolder");
      if (selected) changeFolder(selected);
    } catch (e) {
      setError(String(e));
    } finally {
      working("");
    }
  }

  async function submit(skip: boolean) {
    working(
      skip
        ? t("Sammlung wird geöffnet …", "Opening collection…")
        : folder
          ? t(
              "Import und Fotoindex laufen …",
              "Importing collection and indexing photos…",
            )
          : t("Sammlung wird importiert …", "Importing collection…"),
    );
    setError("");
    try {
      if (skip) {
        await rawRequest("dismissImport");
        finish();
      } else {
        const result = await rawRequest<Imported>("import", {
          folder,
          linkPhotos,
          relocate: linkPhotos && relocate,
        });
        finish(
          summary(result, linkPhotos),
          result.folderError || !!result.indexError,
        );
      }
    } catch (e) {
      setError(String(e));
      if (!skip && linkPhotos) recheck();
    } finally {
      working("");
    }
  }

  return (
    <section className="onboarding" aria-labelledby="setup-title">
      <div className="setup-content">
        {firstRun && (
          <div className="setup-language">
            <label htmlFor="pref-language">
              <span lang="de">Sprache</span> / <span lang="en">Language</span>
            </label>
            <LanguagePicker
              value={language}
              change={changeLanguage}
              disabled={!!busy}
            />
          </div>
        )}
        <div className="setup-intro">
          <img width="54" height="54" src="/crystal-journey.svg" alt="" />
          <div>
            <h1 id="setup-title">
              {firstRun
                ? t(
                    "Willkommen bei Crystal journey",
                    "Welcome to Crystal journey",
                  )
                : t("Sammlung importieren", "Import collection")}
            </h1>
            <p>
              {t(
                "Wähle deine ODS-Tabelle aus. Die App liest die Datei lokal und lässt deine Fotos an ihrem Speicherort.",
                "Choose your ODS spreadsheet. The app reads the file locally and leaves your photos where they are.",
              )}
            </p>
          </div>
        </div>

        <div>
          <h2>{t("ODS-Tabelle", "ODS spreadsheet")}</h2>
          <div className="setup-row">
            <DocumentTable24Regular />
            <div className="path" aria-live="polite">
              {table ? (
                <>
                  {table.name}
                  <small>
                    {specimens(table.specimens)} ·{" "}
                    {table.links
                      ? `${number(table.links)} ${table.links === 1 ? t("Fotoverweis", "photo reference") : t("Fotoverweise", "photo references")}`
                      : t(
                          "Diese Tabelle enthält keine Fotopfade.",
                          "This spreadsheet contains no photo paths.",
                        )}
                  </small>
                </>
              ) : (
                t("Noch keine Tabelle ausgewählt", "No spreadsheet selected")
              )}
            </div>
            <Button disabledFocusable={!!busy} onClick={chooseTable}>
              {table
                ? t("Tabelle ändern …", "Change spreadsheet…")
                : t("Tabelle auswählen …", "Choose spreadsheet…")}
            </Button>
          </div>
          {tableError && (
            <p className="setup-error" role="alert">
              {localizeError(tableError)}
            </p>
          )}
        </div>

        <div>
          <h2>
            {t("Fotoordner für den Index", "Photo folder to index")}{" "}
            <span>(optional)</span>
          </h2>
          <p className="setup-hint">
            {t(
              "Die App durchsucht diesen Ordner samt Unterordnern nach dem Import und ordnet Fotos anhand der Dateinamen zu. Das funktioniert auch, wenn du die Fotopfade der Tabelle überspringst.",
              "After import, the app searches this folder and its subfolders and matches photos by file name. This also works if you skip the spreadsheet’s photo paths.",
            )}
          </p>
          <div className="setup-row">
            <Folder24Regular />
            <div className="path" aria-live="polite">
              {folder || t("Kein Ordner ausgewählt", "No folder selected")}
            </div>
            <Button disabledFocusable={!!busy} onClick={chooseFolder}>
              {folder
                ? t("Ordner ändern …", "Change folder…")
                : t("Ordner auswählen …", "Choose folder…")}
            </Button>
            {folder && (
              <Button
                appearance="subtle"
                disabled={!!busy}
                icon={<Dismiss20Regular />}
                aria-label={t("Auswahl aufheben", "Clear selection")}
                title={t("Auswahl aufheben", "Clear selection")}
                onClick={() => changeFolder(null)}
              />
            )}
          </div>
        </div>

        {!!table?.links && (
          <div className="setup-choice">
            <h2 id="photo-choice">
              {t("Fotopfade aus der Tabelle", "Photo paths in the spreadsheet")}
            </h2>
            <RadioGroup
              aria-labelledby="photo-choice"
              value={choice}
              disabled={!!busy}
              onChange={(_, data) => {
                setChoice(data.value);
                setError("");
                recheck();
              }}
            >
              <Radio
                value="yes"
                label={
                  <span>
                    <strong>{t("Pfade übernehmen", "Use paths")}</strong>
                    <small>
                      {t(
                        "Verknüpft die Fotos an den in der Tabelle angegebenen Speicherorten.",
                        "Link photos at the locations specified in the spreadsheet.",
                      )}
                    </small>
                  </span>
                }
              />
              <Radio
                value="no"
                label={
                  <span>
                    <strong>{t("Pfade überspringen", "Skip paths")}</strong>
                    <small>
                      {folder
                        ? t(
                            "Nur der Fotoindex ordnet Fotos zu.",
                            "Only the photo index will match photos.",
                          )
                        : t(
                            "Du kannst Fotos später in den Einstellungen zuordnen.",
                            "You can match photos later in Settings.",
                          )}
                    </small>
                  </span>
                }
              />
            </RadioGroup>
            {linkPhotos && folder && (
              <Checkbox
                className="setup-relocate"
                checked={relocate}
                disabled={!!busy}
                label={t(
                  "„Fotodatenbank“ in den Pfaden durch den gewählten Ordner ersetzen",
                  "Replace “Fotodatenbank” in the paths with the selected folder",
                )}
                onChange={(_, data) => setRelocate(!!data.checked)}
              />
            )}
            {linkPhotos && (
              <div className="setup-result" aria-live="polite">
                {preview.data ? (
                  <>
                    {preview.data.photos > 0 && <CheckmarkCircle20Filled />}
                    <div>
                      {preview.data.photos
                        ? t(
                            `${number(preview.data.photos)} von ${number(table.links)} ${table.links === 1 ? "Fotoverweis gefunden." : "Fotoverweisen gefunden."}`,
                            `Found ${number(preview.data.photos)} of ${number(table.links)} linked ${table.links === 1 ? "photo" : "photos"}.`,
                          )
                        : folder
                          ? t(
                              "Keine Fotos über die Tabelle gefunden. Der Fotoindex läuft trotzdem.",
                              "No photos found using the spreadsheet. The folder will still be indexed.",
                            )
                          : t(
                              "Keine Fotos gefunden. Überspringe die Pfade oder wähle einen Ordner für den Index.",
                              "No photos found. Skip the paths or choose a folder to index.",
                            )}{" "}
                      {skipped(preview.data)}
                    </div>
                  </>
                ) : preview.error ? (
                  <p className="setup-error">{preview.error}</p>
                ) : (
                  <Spinner
                    size="tiny"
                    label={t(
                      "Fotopfade werden geprüft …",
                      "Checking photo paths…",
                    )}
                  />
                )}
                {(preview.error || preview.data?.photos === 0) && (
                  <Button size="small" disabled={!!busy} onClick={recheck}>
                    {t("Erneut prüfen", "Check again")}
                  </Button>
                )}
              </div>
            )}
          </div>
        )}
        {error && (
          <MessageBar intent="error">
            <MessageBarBody>{localizeError(error)}</MessageBarBody>
          </MessageBar>
        )}
        <div className="setup-actions tools">
          {busy && <Spinner size="tiny" label={busy} />}
          <Button
            appearance="subtle"
            disabledFocusable={!!busy}
            onClick={() => submit(true)}
          >
            {firstRun
              ? t("Ohne Import starten", "Start without importing")
              : t("Abbrechen", "Cancel")}
          </Button>
          <Button
            appearance="primary"
            disabled={!ready || !!busy}
            onClick={() => submit(false)}
          >
            {t("Sammlung importieren", "Import collection")}
          </Button>
        </div>
      </div>
    </section>
  );
}
