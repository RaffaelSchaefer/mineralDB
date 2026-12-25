import { t, localizeError } from "./i18n";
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
  Warning20Regular,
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

// Exakte Kopfzeile aus import.rs, auch in der englischen Oberfläche.
const columns = [
  "A Code",
  "Name",
  "Paragenese",
  "Fundort",
  "Ausbildung",
  "Funddatum",
  "Kaufdatum",
  "Tauschdat.",
  "Kauf-Tauschpreis",
  "Wert DM",
  "",
  "Fotolink auf Datenbank",
  "Zweiter Fotolink auf Datenbank",
];

function FormatGuide() {
  return (
    <div className="odsGuide">
      <p>
        {t(
          "Der Import ist für ODS-Dateien im ursprünglichen Sammlungsformat gedacht. Das erste Tabellenblatt braucht 13 Spalten in fester Reihenfolge.",
          "This import is for ODS files in the original collection format. The first worksheet needs 13 columns in a specific order.",
        )}
      </p>
      <table
        className="odsExample"
        aria-label={t(
          "Beispiel für die ersten vier Spalten",
          "Example of the first four columns",
        )}
      >
        <thead>
          <tr>
            {["A", "B", "C", "D"].map((letter) => (
              <th scope="col" key={letter}>
                {letter}
              </th>
            ))}
          </tr>
        </thead>
        <tbody lang="de">
          <tr>
            {columns.slice(0, 4).map((field) => (
              <td key={field}>{field}</td>
            ))}
          </tr>
          <tr>
            <td>M-2043</td>
            <td>Fluorit</td>
            <td>Baryt</td>
            <td>Grube Clara</td>
          </tr>
        </tbody>
      </table>
      <details>
        <summary>{t("Alle 13 Spalten im Überblick", "All 13 columns")}</summary>
        <p>
          {t(
            "Übernimm diese Überschriften in der ersten Zeile genau so. Spalte K bleibt leer.",
            "Use these exact German headings in the first row. Leave column K empty.",
          )}
        </p>
        <ol type="A">
          {columns.map((field) => (
            <li key={field} lang={field ? "de" : undefined}>
              {field || <em>{t("leer", "empty")}</em>}
            </li>
          ))}
        </ol>
      </details>
    </div>
  );
}

type Props = {
  savedFolder: string | null;
  finish: (summary?: string, warning?: boolean) => void;
};

export default function OdsImport({ savedFolder, finish }: Props) {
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
  const previewPaths = linkPhotos && (!relocate || !!folder);
  const preview = useQuery<PhotoStats>(
    "previewImport",
    previewPaths ? { folder: relocate ? folder : null } : null,
    revision,
  );
  const ready =
    table &&
    (!needsFolder || folder) &&
    (!table.links ||
      choice === "skip" ||
      (linkPhotos && preview.data && (preview.data.photos > 0 || indexPhotos)));

  async function chooseTable() {
    working(t("Tabelle wird geprüft …", "Checking spreadsheet…"));
    try {
      const file = await rawRequest<Table | null>("chooseTable");
      if (!file) return;
      setTable(file);
      setChoice("");
      setIndexPhotos(false);
      setFolder(savedFolder);
      setError("");
      recheck();
    } catch (e) {
      setTable(undefined);
      setChoice("");
      setIndexPhotos(false);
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
    <div className="odsFolder">
      <div className="odsFile">
        <Folder24Regular />
        <div className="path" aria-live="polite">
          {folder ||
            t("Kein Fotoordner ausgewählt", "No photo folder selected")}
        </div>
        <Button disabledFocusable={!!busy} onClick={chooseFolder}>
          {folder
            ? t("Ordner ändern …", "Change folder…")
            : t("Ordner auswählen …", "Choose folder…")}
        </Button>
      </div>
      {folder && folder !== savedFolder && (
        <small>
          {t(
            "Beim Import wird dies dein neuer Fotoordner.",
            "This will become your photo folder when you import.",
          )}
        </small>
      )}
    </div>
  );

  return (
    <section className="odsImport" aria-labelledby="ods-title">
      <div className="odsContent">
        <h1 id="ods-title">
          {t("Sammlung aus ODS importieren", "Import collection from ODS")}
        </h1>
        {table ? (
          <>
            <div className="odsFile odsTable">
              <DocumentTable24Regular />
              <div aria-live="polite">
                <strong className="path">{table.name}</strong>
                <small>
                  {specimens(table.specimens)} ·{" "}
                  {table.links
                    ? `${number(table.links)} ${table.links === 1 ? t("Fotoverweis", "photo reference") : t("Fotoverweise", "photo references")}`
                    : t("Keine Fotoverweise", "No photo references")}
                </small>
              </div>
              <Button disabledFocusable={!!busy} onClick={chooseTable}>
                {t("Tabelle ändern …", "Change spreadsheet…")}
              </Button>
            </div>

            {table.links > 0 && (
              <div className="odsLinks">
                <h2 id="ods-links">
                  {t(
                    "Fotoverweise aus der Tabelle",
                    "Photo references in the spreadsheet",
                  )}
                </h2>
                <p>
                  {t(
                    "Die Fotos bleiben an ihrem Speicherort. Die Sammlung speichert nur die Verknüpfungen.",
                    "Photos stay in their original location. The collection stores only the links.",
                  )}
                </p>
                <RadioGroup
                  aria-labelledby="ods-links"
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
                  <div className="odsRelocate">
                    <p>
                      {t(
                        "Wähle den neuen Speicherort von „Fotodatenbank“. Die Unterordner müssen noch dieselbe Struktur haben.",
                        "Choose the new location of “Fotodatenbank”. Its subfolder structure must be unchanged.",
                      )}
                    </p>
                    {folderPicker}
                  </div>
                )}
                {previewPaths && (
                  <div className="odsPreview" aria-live="polite">
                    {preview.data ? (
                      <>
                        {preview.data.photos === table.links ? (
                          <CheckmarkCircle20Filled />
                        ) : (
                          <Warning20Regular className="odsWarning" />
                        )}
                        <div>
                          {photoPreview(preview.data, table.links, indexPhotos)}{" "}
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

            <div className="odsIndex">
              <Checkbox
                label={t(
                  "Fotos über Dateinamen zuordnen (optional)",
                  "Match photos by file name (optional)",
                )}
                aria-describedby="ods-index-hint"
                checked={indexPhotos}
                disabled={!!busy}
                onChange={(_, data) => {
                  setIndexPhotos(!!data.checked);
                  setError("");
                }}
              />
              <p id="ods-index-hint">
                {t(
                  "Der Fotoindex eignet sich für Dateinamen, die mit der Stufennummer beginnen. Für die Stufe M-2043 passt zum Beispiel",
                  "The photo index works best when file names start with the specimen number. For example, a photo of specimen M-2043 could be named",
                )}{" "}
                <strong>M-2043 Fluorit.jpg</strong>.
              </p>
              {indexPhotos && (
                <>
                  {!relocate && folderPicker}
                  <p>
                    {t(
                      "Nach dem Import durchsucht die App diesen Ordner samt Unterordnern.",
                      "After import, the app searches this folder and its subfolders.",
                    )}
                  </p>
                </>
              )}
            </div>
          </>
        ) : (
          <FormatGuide />
        )}
        {error && (
          <MessageBar intent="error">
            <MessageBarBody>{localizeError(error)}</MessageBarBody>
          </MessageBar>
        )}
        <div className="odsActions tools">
          {busy && <Spinner size="tiny" label={busy} />}
          <Button
            appearance="subtle"
            disabledFocusable={!!busy}
            onClick={() => submit(true)}
          >
            {t("Abbrechen", "Cancel")}
          </Button>
          {table ? (
            <Button
              appearance="primary"
              disabled={!ready || !!busy}
              onClick={() => submit(false)}
            >
              {t("Sammlung importieren", "Import collection")}
            </Button>
          ) : (
            <Button
              appearance="primary"
              icon={<DocumentTable24Regular />}
              disabledFocusable={!!busy}
              onClick={chooseTable}
            >
              {t("ODS-Datei auswählen …", "Choose ODS file…")}
            </Button>
          )}
        </div>
      </div>
    </section>
  );
}
