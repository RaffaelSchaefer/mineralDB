import { useReducer, useState } from "react";
import {
  Button,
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
      `${number(result.photos)} ${result.photos === 1 ? "Foto" : "Fotos"} verknüpft.`,
      skipped(result),
    );
  } else if (result.links) {
    parts.push("Fotos wurden übersprungen.");
  }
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
  const [busy, working] = useState("");
  const [tableError, setTableError] = useState("");
  const [error, setError] = useState("");
  const [revision, recheck] = useReducer((current: number) => current + 1, 0);
  const linkPhotos = choice === "yes";
  const preview = useQuery<PhotoStats>(
    "previewImport",
    linkPhotos ? { folder } : null,
    revision,
  );
  const ready =
    table &&
    (!table.links || choice === "no" || (linkPhotos && !!preview.data?.photos));

  async function chooseTable() {
    working("Tabelle wird geprüft …");
    try {
      const file = await request<Table | null>("chooseTable");
      if (!file) return;
      setTable(file);
      setTableError("");
      setChoice("");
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
    setError("");
    recheck();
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
    working(skip ? "Sammlung wird geöffnet …" : "Sammlung wird importiert …");
    setError("");
    try {
      if (skip) {
        await request("dismissImport");
        finish();
      } else {
        const result = await request<Imported>("import", {
          folder,
          linkPhotos,
        });
        finish(summary(result, linkPhotos), result.folderError);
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
              Wähle deine .ods Tabelle aus. Die App liest die Datei lokal und
              lässt deine Fotos an ihrem Speicherort.
            </p>
          </div>
        </div>

        <div>
          <h2>.ods Tabelle</h2>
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
            Fotoordner <span>(optional)</span>
          </h2>
          <div className="setup-row">
            <Folder24Regular />
            <div className="path" aria-live="polite">
              {folder || "Wähle den Ordner mit deinen Fotos und Unterordnern."}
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
            <h2 id="photo-choice">
              Möchtest du die Fotopfade aus deiner .ods Tabelle gleich
              übernehmen?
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
                    <strong>Ja, Fotos jetzt verknüpfen</strong>
                    <small>
                      Die Fotos bleiben an ihrem Speicherort. Die App speichert
                      nur die Pfade.
                    </small>
                  </span>
                }
              />
              <Radio
                value="no"
                label={
                  <span>
                    <strong>Nein, nur Stufen importieren</strong>
                    <small>
                      {folder && "Die App merkt sich den Ordner. "}Du kannst
                      Fotos später in den Einstellungen zuordnen.
                    </small>
                  </span>
                }
              />
            </RadioGroup>
            {linkPhotos && (
              <div className="setup-result" aria-live="polite">
                {preview.data ? (
                  <>
                    {preview.data.photos > 0 && <CheckmarkCircle20Filled />}
                    <div>
                      {preview.data.photos
                        ? `${number(preview.data.photos)} von ${number(table.links)} ${table.links === 1 ? "Fotoverweis gefunden." : "Fotoverweisen gefunden."}`
                        : "Keine Fotos gefunden. Wähle einen anderen Ordner oder importiere nur die Stufen."}{" "}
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
