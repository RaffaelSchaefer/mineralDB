# Mineraliensammlung 0.1.0

Erste lokale Desktop-Version für die private Sammlung. Unter [releases](releases) liegen die App für Macs mit Apple Silicon und die ZIP für Windows 11 x64. Die Programme enthalten weder die Sammlungsdatei noch Beispielbilder.

## Ausprobieren

Auf dem Entwicklungs-Mac ist der JSON-Bestand vom 19.11.2021 bereits importiert. Öffne die App und suche nach **Menzenschwand**. Die 89 Treffer lassen sich mit dem Filter **Mineral** weiter eingrenzen. Ein Klick auf eine Zeile öffnet die Details. Unter **Originaldaten des Imports** stehen alle zwölf ursprünglichen Felder, auch nach späteren Änderungen.

Auf Windows die ZIP vollständig entpacken und die EXE neben der DLL belassen. Diese erste Windows-Version wurde auf macOS kompiliert. Sie ist unsigniert und auf Windows noch ungeprüft. Sie benötigt WebView2. Der Mac-Build ist lokal signiert und nicht notarisiert.

Auf einem neuen Rechner gibt es zwei Möglichkeiten.

- Falls die Sammlung schon bearbeitet wurde, auf dem bisherigen Rechner unter **Einstellungen → Jetzt sichern** eine SQLite-Sicherung erstellen. Auf dem Zielgerät unter **Einstellungen → Wiederherstellen** diese Datei auswählen.
- Für den ursprünglichen Stand in der leeren Sammlung **Sammlung importieren** wählen und die separat übertragene Datei [mineral_data_german_211119.json](dataset/mineral_data_german_211119.json) öffnen. Der Import ist nur in eine leere Datenbank möglich. Ein Fehler bricht den gesamten Import ab.

Es gibt keinen Abgleich zwischen Geräten. Bearbeite die Sammlung immer auf einem Hauptrechner. Sichere die Datenbank und die Fotodateien regelmäßig auf einem anderen Laufwerk. Sicherungen enthalten private Sammlungsdaten im Klartext.

## Bedienung

- **Sammlung** durchsucht Nummer, Mineral und Fundort. Mehrere Wörter müssen alle vorkommen. Strg+F bzw. ⌘F springt zur Suche. Die Überschriften sortieren die Liste, zuerst nach Nummer in natürlicher Reihenfolge. Kästchen wählen Stufen zum Drucken oder für den CSV-Export aus. Ohne Auswahl exportiert die App alle Treffer. Die CSV ist ein Tabellenauszug. Für einen Umzug die SQLite-Sicherung verwenden.
- **Neue Stufe** benötigt einen Mineralnamen. Bei einer schon vergebenen Nummer zeigt die App die vorhandene Stufe an. Erst „Trotzdem speichern“ legt einen weiteren unabhängigen Eintrag an. Beim Bearbeiten einer historischen Dublette darf die Nummer unverändert bleiben. Neue Werte sind in Euro, Altwerte in DM. Die zusätzliche Euro-Anzeige ist abschaltbar.
- **Fotos** zeigt Stufen mit manuell verknüpften Dateien. In der Stufe über „Foto hinzufügen“ lokale JPEG-, PNG- oder WebP-Dateien wählen. Die Verknüpfung speichert den absoluten Pfad. Entfernen einer Verknüpfung lässt die Datei unangetastet. Beim Umzug die Originale separat mitnehmen. Ändert sich der Pfad, muss das Foto neu verknüpft werden. Die 6.652 alten Fotoverweise enthalten keine verwendbaren Pfade. Das Symbol in der Tabelle weist auch auf solche Verweise hin.
- **Fundstellenkarte** zeigt die Zahl der Stufen pro Punkt. Blaue Kreise stehen für die ungefähre Lage von Fundgebieten, grüne für gespeicherte Fundorte. Bei wenig Platz zeigt ein Kreis die Summe mehrerer Punkte. Ein Klick zoomt hinein und öffnet die zugehörigen Fundorte rechts.
- **Einstellungen** enthält Darstellung, Schriftgröße, Währungsanzeige und manuelle Sicherung. Die Wiederherstellung überprüft die gewählte Sicherung und legt vorher eine Sicherheitskopie neben der aktiven Datenbank an. Die Einstellung der Anzeige bleibt pro Gerät lokal. Strg bzw. ⌘ und Plus oder Minus ändern die Schriftgröße.

## Fundorte verorten

Der Altbestand enthält keine Koordinaten. Die App erkennt lokal Gebietsnamen im Fundorttext und zeigt die Stufen am ungefähren Mittelpunkt des Gebiets. Die Übersicht erfasst so 19.354 von 35.405 Stufen in 25 Gebieten. Die übrigen Stufen bleiben in der Sammlung auffindbar. Die geschätzten Positionen werden nie in der Datenbank gespeichert.

Suche rechts nach einem Fundort oder wähle ihn über einen Kreis aus. Klicke dann auf die gewünschte Stelle der Karte oder gib Dezimalgrade ein. „Position speichern“ gilt für alle Stufen mit diesem Fundort. Sie wechseln vom Gebiet zum eigenen Punkt. „Entfernen“ hebt die manuelle Zuordnung wieder auf.

OpenFreeMap liefert beim Öffnen online die Grundkarte. Daraus kann der Anbieter den angezeigten Kartenausschnitt ableiten. Die App sendet keine Sammlungszeilen, Fotos oder Ortsnamen an einen Geocoding-Dienst. Die manuelle Eingabe bleibt ohne Netz verfügbar.

## Lokale Daten

| System | Datenbank |
|---|---|
| macOS | `~/Library/Application Support/de.mineraldb.sammlung/Mineralien.sqlite` |
| Windows | `%LOCALAPPDATA%\de.mineraldb.sammlung\Mineralien.sqlite` |

SQLite mit FTS5, getrennten Fundorten und Fotoverweisen. Jede Stufe hat eine eigene ID. Der Import ermittelt das Land anhand des letzten Ortsbestandteils und der [Zuordnungstabelle](app/src-tauri/src/countries.json). Erwerbsart, Quelle und Jahr sind Näherungen aus den Altspalten. Unklare Freitexte bleiben im Originaldatensatz erhalten. Die Werte werden in ganzen Pfennigen bzw. Cent gespeichert.

## Nächster Schritt für Fotos

Ein aktualisierbarer lokaler Index soll Dateinamen und Ordner unter selbst gewählten Wurzeln nach dem A-Code durchsuchen. Treffer bleiben Vorschläge, bis der Sammler sie der richtigen Stufe zuordnet. Wichtig sind exakte Nummerngrenzen (zum Beispiel „-1“ gegenüber „-10“), mehrfach vergebene Nummern und der Schutz schon bestätigter Verknüpfungen beim Aktualisieren. Im ersten Stand gibt es nur die manuelle Verknüpfung.

## Entwicklung

Benötigt werden Node.js ab 22.12, npm, Rust und die nativen Voraussetzungen für Tauri 2. Die Oberfläche verwendet React, TypeScript, Fluent UI React v9 und MapLibre GL JS. Alle Befehle ab Projektwurzel.

```sh
cd app
npm ci
npm run check
npm test
npm start
```

`npm start` öffnet die Desktop-App mit dem lokalen Vite-Server. Die Entwicklungs-App verwendet dieselbe Datenbank wie die gepackte App. Für Tests erzeugt Rust separate temporäre Datenbanken. Der Bestandstest läuft, wenn die lokale JSON-Datei vorliegt.

### Codequalität

Im Verzeichnis `app` prüft `npm run check` die Formatierung mit Oxfmt, die Regeln von Oxlint und die TypeScript-Typen. Der Befehl verändert keine Dateien. Oxlint nutzt Typinformationen und prüft unter anderem React-Hooks, Barrierefreiheit und Importzyklen. Warnungen lassen die Prüfung fehlschlagen.

| Aufgabe | Prüfen | Änderungen anwenden |
|---|---|---|
| Formatierung | `npm run format:check` | `npm run format` |
| Lint-Regeln | `npm run lint` | `npm run lint:fix` |

Die Konfiguration steht in [`.oxfmtrc.json`](app/.oxfmtrc.json) und [`.oxlintrc.json`](app/.oxlintrc.json). Der Rust-Teil, generierte Dateien und die npm-Lockdatei bleiben von der Formatierung ausgenommen.

### Build und Rust-Prüfung

```sh
npm run build
cargo fmt --manifest-path src-tauri/Cargo.toml --check
cargo clippy --manifest-path src-tauri/Cargo.toml --all-targets -- -D warnings
# Auf macOS
npm run tauri build -- --bundles app
# Auf Windows mit Visual Studio Build Tools
npm run tauri build -- --bundles nsis
```

Die Ausgabe liegt unter `app/src-tauri/target/release/bundle/`. Der vorhandene Windows-Testbuild ist ein ZIP mit EXE und WebView2Loader.dll. [Prüfprotokoll](design-qa.md) und [Designentscheidungen](research/00-zusammenfassung.md).
