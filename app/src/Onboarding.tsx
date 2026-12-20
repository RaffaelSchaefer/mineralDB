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
import { number, request, useQuery } from "./api";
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
  return `${number(n)} ${n === 1 ? "Stufe" : "Stufen"}`;
}

function skipped({ missing, unsupported }: PhotoStats) {
  return [
    missing > 0 &&
      `${number(missing)} ${missing === 1 ? "Datei fehlt" : "Dateien fehlen"}.`,
    unsupported > 0 &&
      `${number(unsupported)} ${unsupported === 1 ? "Datei hat" : "Dateien haben"} ein nicht unterstütztes Format.`,
  ]
    .filter(Boolean)
    .join(" ");
}

function summary(result: Imported, linkPhotos: boolean) {
  const parts = [`${specimens(result.specimens)} importiert.`];
  if (linkPhotos) {
    parts.push(
      `${number(result.photos)} ${result.photos === 1 ? "Foto" : "Fotos"} über die Tabelle verknüpft.`,
      skipped(result),
    );
  } else if (result.links) {
    parts.push("Fotopfade der Tabelle übersprungen.");
  }
  if (result.index) {
    const { added, ambiguous, unknown } = result.index;
    parts.push(
      `Fotoindex mit ${number(added)} ${added === 1 ? "neuer Verknüpfung" : "neuen Verknüpfungen"}.`,
    );
    const open = ambiguous + unknown;
    if (open)
      parts.push(
        `${number(open)} ${open === 1 ? "Foto" : "Fotos"} ohne Zuordnung. Die Liste findest du unter „Einstellungen → Fotos“.`,
      );
  }
  if (result.indexError)
    parts.push(
      `Der Fotoindex konnte nicht erstellt werden. ${result.indexError} Versuche es unter „Einstellungen → Fotos“ erneut.`,
    );
  if (result.folderError)
    parts.push(
      "Der Fotoordner konnte nicht gespeichert werden. Wähle ihn unter „Einstellungen → Fotos“ erneut aus.",
    );
  return parts.filter(Boolean).join(" ");
}

type Props = {
  firstRun: boolean;
  savedFolder: string | null;
  finish: (summary?: string, warning?: boolean) => void;
};

export default function Onboarding({ firstRun, savedFolder, finish }: Props) {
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
    working("Tabelle wird geprüft …");
    try {
      const file = await request<Table | null>("chooseTable");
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
    working("Fotoordner auswählen …");
    try {
      const selected = await request<string | null>("chooseImportFolder");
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
        ? "Sammlung wird geöffnet …"
        : folder
          ? "Import und Fotoindex laufen …"
          : "Sammlung wird importiert …",
    );
    setError("");
    try {
      if (skip) {
        await request("dismissImport");
        finish();
      } else {
        const result = await request<Imported>("import", {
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
        <div className="setup-intro">
          <img width="54" height="54" src="/crystal-journey.svg" alt="" />
          <div>
            <h1 id="setup-title">
              {firstRun
                ? "Willkommen bei Crystal journey"
                : "Sammlung importieren"}
            </h1>
            <p>
              Wähle deine ODS-Tabelle aus. Die App liest die Datei lokal und
              lässt deine Fotos an ihrem Speicherort.
            </p>
          </div>
        </div>

        <div>
          <h2>ODS-Tabelle</h2>
          <div className="setup-row">
            <DocumentTable24Regular />
            <div className="path" aria-live="polite">
              {table ? (
                <>
                  {table.name}
                  <small>
                    {specimens(table.specimens)} ·{" "}
                    {table.links
                      ? `${number(table.links)} ${table.links === 1 ? "Fotoverweis" : "Fotoverweise"}`
                      : "Diese Tabelle enthält keine Fotopfade."}
                  </small>
                </>
              ) : (
                "Noch keine Tabelle ausgewählt"
              )}
            </div>
            <Button disabledFocusable={!!busy} onClick={chooseTable}>
              {table ? "Tabelle ändern …" : "Tabelle auswählen …"}
            </Button>
          </div>
          {tableError && (
            <p className="setup-error" role="alert">
              {tableError}
            </p>
          )}
        </div>

        <div>
          <h2>
            Fotoordner für den Index <span>(optional)</span>
          </h2>
          <p className="setup-hint">
            Die App durchsucht diesen Ordner samt Unterordnern nach dem Import
            und ordnet Fotos anhand der Dateinamen zu. Das funktioniert auch,
            wenn du die Fotopfade der Tabelle überspringst.
          </p>
          <div className="setup-row">
            <Folder24Regular />
            <div className="path" aria-live="polite">
              {folder || "Kein Ordner ausgewählt"}
            </div>
            <Button disabledFocusable={!!busy} onClick={chooseFolder}>
              {folder ? "Ordner ändern …" : "Ordner auswählen …"}
            </Button>
            {folder && (
              <Button
                appearance="subtle"
                disabled={!!busy}
                icon={<Dismiss20Regular />}
                aria-label="Auswahl aufheben"
                title="Auswahl aufheben"
                onClick={() => changeFolder(null)}
              />
            )}
          </div>
        </div>

        {!!table?.links && (
          <div className="setup-choice">
            <h2 id="photo-choice">Fotopfade aus der Tabelle</h2>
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
                    <strong>Pfade übernehmen</strong>
                    <small>
                      Verknüpft die Fotos an den in der Tabelle angegebenen
                      Speicherorten.
                    </small>
                  </span>
                }
              />
              <Radio
                value="no"
                label={
                  <span>
                    <strong>Pfade überspringen</strong>
                    <small>
                      {folder
                        ? "Nur der Fotoindex ordnet Fotos zu."
                        : "Du kannst Fotos später in den Einstellungen zuordnen."}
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
                label="„Fotodatenbank“ in den Pfaden durch den gewählten Ordner ersetzen"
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
                        ? `${number(preview.data.photos)} von ${number(table.links)} ${table.links === 1 ? "Fotoverweis gefunden." : "Fotoverweisen gefunden."}`
                        : folder
                          ? "Keine Fotos über die Tabelle gefunden. Der Fotoindex läuft trotzdem."
                          : "Keine Fotos gefunden. Überspringe die Pfade oder wähle einen Ordner für den Index."}{" "}
                      {skipped(preview.data)}
                    </div>
                  </>
                ) : preview.error ? (
                  <p className="setup-error">{preview.error}</p>
                ) : (
                  <Spinner size="tiny" label="Fotopfade werden geprüft …" />
                )}
                {(preview.error || preview.data?.photos === 0) && (
                  <Button size="small" disabled={!!busy} onClick={recheck}>
                    Erneut prüfen
                  </Button>
                )}
              </div>
            )}
          </div>
        )}
        {error && (
          <MessageBar intent="error">
            <MessageBarBody>{error}</MessageBarBody>
          </MessageBar>
        )}
        <div className="setup-actions tools">
          {busy && <Spinner size="tiny" label={busy} />}
          <Button
            appearance="subtle"
            disabledFocusable={!!busy}
            onClick={() => submit(true)}
          >
            {firstRun ? "Ohne Import starten" : "Abbrechen"}
          </Button>
          <Button
            appearance="primary"
            disabled={!ready || !!busy}
            onClick={() => submit(false)}
          >
            Sammlung importieren
          </Button>
        </div>
      </div>
    </section>
  );
}
