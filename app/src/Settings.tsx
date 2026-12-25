import { useState } from "react";
import {
  Button,
  RadioGroup,
  Radio,
  Spinner,
  Switch,
} from "@fluentui/react-components";
import {
  Save20Regular,
  History20Regular,
  ArrowExportLtr20Regular,
  ArrowImport20Regular,
  ArrowSync20Regular,
  FolderOpen20Regular,
  BookOpen20Regular,
} from "@fluentui/react-icons";
import { type Meta, type Prefs, type Notice, number, request } from "./api";
import { Confirm, exportXlsx } from "./shared";
import licenses from "../THIRD-PARTY-NOTICES.txt?raw";

const features = [
  ["galleryEnabled", "Fotogalerie"],
  ["mapEnabled", "Fundstellenkarte"],
  ["labelsEnabled", "Etiketten"],
  ["excelEnabled", "Liste als Excel"],
] as const;

type Props = {
  meta: Meta;
  prefs: Prefs;
  setPrefs: (p: Prefs) => void;
  notify: Notice;
  refresh: (restored: boolean) => void;
  startImport: () => void;
  startTutorial: () => void;
  indexPhotos: () => void;
};
export default function Settings({
  meta,
  prefs,
  setPrefs,
  notify,
  refresh,
  startImport,
  startTutorial,
  indexPhotos,
}: Props) {
  const [confirm, set] = useState(false);
  const [pending, setPending] = useState<string>();
  const busy = !!pending;
  async function showHidden(show: boolean) {
    setPending("showHidden");
    try {
      await request("showHidden", { show });
      refresh(false);
    } catch (e) {
      notify(String(e), true);
    } finally {
      setPending(undefined);
    }
  }
  async function run(
    action: "backup" | "restore" | "export" | "chooseFolder" | "saveUnassigned",
  ) {
    set(false);
    setPending(action);
    try {
      if (action === "export") {
        await exportXlsx(
          await request<number[]>("find", { filter: {} }),
          notify,
        );
        return;
      }
      const path = await request<string | null>(action);
      if (!path) return;
      if (action === "restore" || action === "chooseFolder")
        refresh(action === "restore");
      if (action !== "chooseFolder")
        notify(
          {
            backup: "Sicherung gespeichert in ",
            restore: "Wiederhergestellt. Vorherige Sammlung gesichert in ",
            saveUnassigned: "Excel-Liste gespeichert in ",
          }[action] + path,
        );
    } catch (e) {
      notify(String(e), true);
    } finally {
      setPending(undefined);
    }
  }
  return (
    <section className="sheet settings">
      <h1>Einstellungen</h1>
      <div className="columns">
        <div className="stack">
          <article>
            <h2>Darstellung</h2>
            <strong>Farbschema</strong>
            <RadioGroup
              aria-label="Farbschema"
              layout="horizontal"
              value={prefs.theme}
              onChange={(_, d) =>
                setPrefs({ ...prefs, theme: d.value as Prefs["theme"] })
              }
            >
              <Radio value="light" label="Hell" />
              <Radio value="dark" label="Dunkel" />
              <Radio value="system" label="Wie System" />
            </RadioGroup>
            <strong>Schriftgröße</strong>
            <RadioGroup
              aria-label="Schriftgröße"
              layout="horizontal"
              value={String(prefs.size)}
              onChange={(_, d) => setPrefs({ ...prefs, size: Number(d.value) })}
            >
              {["Normal", "Groß", "Sehr groß"].map((size, i) => (
                <Radio key={size} value={String(i)} label={size} />
              ))}
            </RadioGroup>
            <p>Strg und Plus oder Minus ändern die Schriftgröße jederzeit.</p>
          </article>
          <article>
            <h2>Funktionen</h2>
            <div className="featureSwitches">
              {features.map(([key, label]) => (
                <Switch
                  key={key}
                  label={label}
                  checked={prefs[key]}
                  onChange={(_, d) => setPrefs({ ...prefs, [key]: d.checked })}
                />
              ))}
            </div>
            <p>
              Die Auswahl gilt für dieses Gerät. Deine Daten und Designs bleiben
              beim Ausschalten erhalten.
            </p>
          </article>
          <article>
            <h2>Nachschlagen</h2>
            <div className="referenceSetting">
              <Switch
                label="Kenndaten anzeigen"
                aria-describedby="facts-hint"
                checked={prefs.mineralFacts}
                onChange={(_, d) =>
                  setPrefs({ ...prefs, mineralFacts: d.checked })
                }
              />
              <p id="facts-hint">
                Formel, Kristallsystem und Mohs-Härte aus Wikidata stehen in den
                Stufendetails offline zur Verfügung.
              </p>
            </div>
            <div className="referenceSetting">
              <Switch
                label="Links zum Mineralienatlas anzeigen"
                aria-describedby="atlas-hint"
                checked={prefs.atlas}
                onChange={(_, d) => setPrefs({ ...prefs, atlas: d.checked })}
              />
              <p id="atlas-hint">
                Erst beim Öffnen im Standardbrowser erhält mineralienatlas.de
                den Mineralnamen oder den gespeicherten Fundort-Link.
              </p>
            </div>
            {prefs.mapEnabled && (
              <div className="referenceSetting">
                <Switch
                  label="Fundorterkennung auf der Karte anbieten"
                  aria-describedby="locations-hint"
                  checked={prefs.locationSuggestions}
                  onChange={(_, d) =>
                    setPrefs({ ...prefs, locationSuggestions: d.checked })
                  }
                />
                <p id="locations-hint">
                  Der Abgleich mit Wikidata, GeoNames und OpenStreetMap läuft
                  lokal auf Wunsch. Gespeicherte Positionen bleiben erhalten.
                </p>
              </div>
            )}
          </article>
          <article>
            <h2>Währung</h2>
            <p>
              Neue Werte werden in Euro erfasst. Vorhandene Werte bleiben in
              D-Mark.
            </p>
            <Switch
              label="DM-Werte zusätzlich in Euro anzeigen (1 € = 1,95583 DM)"
              checked={prefs.convert}
              onChange={(_, d) => setPrefs({ ...prefs, convert: d.checked })}
            />
          </article>
          <article>
            <h2>Erste Schritte</h2>
            <p>Lerne die wichtigsten Funktionen der Sammlung kennen.</p>
            <Button icon={<BookOpen20Regular />} onClick={startTutorial}>
              Tutorial starten
            </Button>
          </article>
          <article>
            <details>
              <summary>Lizenzhinweise</summary>
              <pre style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>
                {licenses}
              </pre>
            </details>
          </article>
        </div>
        <div className="stack">
          <article>
            <h2>Fotos</h2>
            <p>
              Fotos bleiben am ursprünglichen Ort. Die Sammlung speichert den
              Dateipfad.
            </p>
            <p>
              {number(meta.photos)} Stufen mit sichtbaren Fotos ·{" "}
              {number(meta.refs)} Stufen mit alten Fotoverweisen
            </p>
            <Switch
              label="Ausgeblendete Fotos anzeigen"
              checked={meta.showHidden}
              disabled={busy}
              onChange={(_, d) => showHidden(d.checked)}
            />
            <strong>Fotoordner</strong>
            <p style={{ overflowWrap: "anywhere" }}>
              {meta.folder ?? "Noch kein Ordner gewählt."}
            </p>
            <p>
              „Fotos zuordnen“ durchsucht den Ordner samt Unterordnern und
              verknüpft jedes Bild mit der Stufe, deren Nummer am Anfang des
              Dateinamens steht. Verknüpfungen zu Dateien, die es nicht mehr
              gibt, werden entfernt.
            </p>
            <div className="tools">
              <Button
                icon={<FolderOpen20Regular />}
                disabled={busy}
                onClick={() => run("chooseFolder")}
              >
                Ordner wählen …
              </Button>
              <Button
                icon={<ArrowSync20Regular />}
                disabled={busy || !meta.folder || !meta.count}
                onClick={indexPhotos}
              >
                Fotos zuordnen
              </Button>
              {meta.unassigned > 0 && (
                <Button
                  disabled={busy}
                  icon={
                    pending === "saveUnassigned" ? (
                      <Spinner size="tiny" />
                    ) : (
                      <ArrowExportLtr20Regular />
                    )
                  }
                  onClick={() => run("saveUnassigned")}
                >
                  Offene Fotos als Excel-Liste … ({number(meta.unassigned)})
                </Button>
              )}
            </div>
          </article>
          <article>
            <h2>Sicherung</h2>
            <p>
              Die Sicherung enthält alle Stufen, den Papierkorb, Fundorte und
              Fotopfade. Sichere die Fotodateien separat.
            </p>
            <div className="tools">
              <Button
                appearance="primary"
                icon={<Save20Regular />}
                disabled={busy}
                onClick={() => run("backup")}
              >
                Jetzt sichern
              </Button>
              <Button
                icon={<History20Regular />}
                disabled={busy}
                onClick={() => set(true)}
              >
                Wiederherstellen …
              </Button>
            </div>
          </article>
          <article>
            <h2>Daten</h2>
            <p>
              Mineralien.sqlite · {number(meta.count)} Stufen ·{" "}
              {number(meta.places.length)} Fundorte
            </p>
            {!meta.count ? (
              <Button icon={<ArrowImport20Regular />} onClick={startImport}>
                ODS importieren …
              </Button>
            ) : (
              <Button
                disabled={busy}
                icon={
                  pending === "export" ? (
                    <Spinner size="tiny" />
                  ) : (
                    <ArrowExportLtr20Regular />
                  )
                }
                onClick={() => run("export")}
              >
                {pending === "export"
                  ? "Excel-Datei wird erstellt …"
                  : "Sammlung als Excel-Datei (.xlsx) exportieren …"}
              </Button>
            )}
          </article>
        </div>
      </div>
      {confirm && (
        <Confirm
          title="Sammlung wiederherstellen?"
          text="Die ausgewählte Sicherung ersetzt alle aktuellen Stufen und Fotopfade. Vorher wird die bisherige Datenbank im Datenordner gesichert."
          action="Sicherung auswählen …"
          accept={() => run("restore")}
          cancel={() => set(false)}
        />
      )}
    </section>
  );
}
