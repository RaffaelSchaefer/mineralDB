# <img src="app/public/crystal-journey.svg" width="40" alt=""> Crystal journey

Crystal journey verwaltet deine Mineraliensammlung lokal auf deinem Rechner. Unter [Releases](https://github.com/RaffaelSchaefer/mineralDB/releases/latest) liegen die DMG für Macs mit Apple Silicon und der Installer für Windows 11 x64. Die App sucht beim Start nach einer neuen Version und spielt sie auf Knopfdruck ein. Die Programme enthalten weder die Sammlungsdatei noch Beispielbilder.

## Ausprobieren

Nach dem Import der Tabelle `Mineraliensammlung 047 2026.ods` enthält die Sammlung 55.671 Stufen. Öffne die App und suche nach **Menzenschwand**. Die 99 Treffer lassen sich mit dem Filter **Mineral** weiter eingrenzen. Ein Klick auf eine Zeile öffnet die Details. Unter **Originaldaten des Imports** stehen alle zwölf ursprünglichen Felder, auch nach späteren Änderungen.

Auf Windows den Installer (`…-setup.exe`) ausführen. Er ist unsigniert, SmartScreen fragt deshalb nach („Weitere Informationen“, „Trotzdem ausführen“), und lädt WebView2 bei Bedarf nach. Auf dem Mac die App aus der DMG nach „Programme“ ziehen. Sie ist nur ad-hoc signiert und nicht notarisiert: Beim ersten Start blockiert macOS sie, freigeben geht unter Systemeinstellungen, Datenschutz & Sicherheit, „Trotzdem öffnen“. Die Version 0.1.0 (ZIP bzw. kopierte App) kann sich noch nicht selbst aktualisieren, sie wird einmal von Hand durch ein Release ersetzt. Die Sammlung bleibt dabei erhalten.

**Umstieg auf Crystal journey** – Die App öffnet die bisherige Sammlung automatisch. Unter Windows kann die alte Version installiert bleiben. Starte künftig **Crystal journey** über das Startmenü. Wenn du die alte Version deinstallierst, behalte die App-Daten, da beide Versionen dieselbe Sammlung verwenden. Auf dem Mac kann die aktualisierte App im Finder noch den alten Dateinamen tragen.

Auf einem neuen Rechner gibt es zwei Möglichkeiten.

- Falls die Sammlung schon bearbeitet wurde, auf dem bisherigen Rechner unter **Einstellungen → Jetzt sichern** eine SQLite-Sicherung erstellen. Auf dem Zielgerät unter **Einstellungen → Wiederherstellen** diese Datei auswählen.
- Für den ursprünglichen Stand in der leeren Sammlung **Sammlung importieren** wählen und die Tabelle `Mineraliensammlung 047 2026.ods` an ihrem gewohnten Ort öffnen. Die App verknüpft dabei die in der Tabelle verlinkten Fotos (JPG, PNG, WebP), sofern der Ordner `Fotodatenbank` neben dem Ordner der Tabelle liegt, also unter `<Ordner der Tabelle>/../Fotodatenbank`. Eine Kopie der Tabelle an anderer Stelle findet keine Fotos; die Meldung nach dem Import nennt die Zahl der verknüpften Fotos. Der Import ist nur in eine leere Datenbank möglich. Ein Fehler bricht den gesamten Import ab.

Es gibt keinen Abgleich zwischen Geräten. Bearbeite die Sammlung immer auf einem Hauptrechner. Sichere die Datenbank und die Fotodateien regelmäßig auf einem anderen Laufwerk. Sicherungen enthalten private Sammlungsdaten im Klartext.

## Bedienung

- **Sammlung** durchsucht Nummer, Mineral, Paragenese, Fundort, Ausbildung und Erwerb (Art, Quelle, Jahr), auch nach Wortteilen. Mehrere Wörter müssen alle vorkommen. Die Treffer stehen nach Relevanz: Ein Treffer in der Nummer zählt mehr als einer im Mineral, dann folgen die übrigen Felder in der genannten Reihenfolge. Im selben Feld steht das ganze Wort vor dem Wortanfang und dem Wortteil. Strg+F bzw. ⌘F springt zur Suche. Die Überschriften sortieren die Liste, ohne Suche zuerst nach Nummer in natürlicher Reihenfolge. „Nach Relevanz sortieren“ hinter dem „…“ der Kopfzeile führt zur Relevanz zurück. Erwerb und Wert liegen nicht offen, sondern in der Liste und in der Stufe hinter „…“. Das „…“ in der Kopfzeile sortiert danach. Kästchen wählen Stufen für den CSV-Export aus. Ohne Auswahl exportiert die App alle Treffer. Die CSV ist ein Tabellenauszug. Für einen Umzug die SQLite-Sicherung verwenden.
- **Neue Stufe** benötigt einen Mineralnamen. Bei einer schon vergebenen Nummer zeigt die App die vorhandene Stufe an. Erst „Trotzdem speichern“ legt einen weiteren unabhängigen Eintrag an. Beim Bearbeiten einer historischen Dublette darf die Nummer unverändert bleiben. Neue Werte sind in Euro, Altwerte in DM. Die zusätzliche Euro-Anzeige ist abschaltbar.
- **Fotos** zeigt Stufen mit verknüpften Dateien. Einen ganzen Ordner ordnet „Fotos zuordnen“ in den Einstellungen zu, siehe [Fotoindex](#fotoindex). In der Stufe über „Foto hinzufügen“ lokale JPEG-, PNG- oder WebP-Dateien wählen. Die Verknüpfung speichert den absoluten Pfad. Entfernen einer Verknüpfung lässt die Datei unangetastet. Beim Umzug die Originale separat mitnehmen. Ändert sich der Pfad, muss das Foto neu verknüpft werden. Die 6.652 alten Fotoverweise enthalten keine verwendbaren Pfade. Das Symbol in der Tabelle weist auch auf solche Verweise hin.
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

## Fotoindex

In den Einstellungen einen Fotoordner wählen, zum Beispiel `#Gesamtforum`, und „Fotos zuordnen“ starten. Die App durchsucht den Ordner samt Unterordnern nach JPG, PNG und WebP und entscheidet für jede Datei in dieser Reihenfolge:

1. Steht der Dateiname im alten Fotoverweis einer Stufe, gehört das Foto zu dieser Stufe. Der alte Verweis gilt auch dann, wenn der Dateiname mit einer anderen Nummer beginnt. Nennen mehr als drei Stufen den Namen, ist er zu allgemein (etwa „01“) und diese Regel entfällt.
2. Sonst zählt die Nummer am Anfang des Dateinamens. Gesucht wird die längste bekannte Nummer, auf die ein Leerzeichen oder das Ende des Namens folgt. „-1“ trifft deshalb nicht „-10“, und Nummern mit Leerzeichen bleiben ganz.
3. Ist die Nummer mehrfach vergeben, entscheidet der Rest des Dateinamens. Er wird mit Mineral, Fundort und Paragenese der Stufen verglichen, und nur ein eindeutig bester Treffer gilt.

Was danach offen bleibt, lässt sich als CSV-Liste speichern und über „Foto hinzufügen“ von Hand verknüpfen. Die Meldung nach dem Lauf nennt, wie viele Fotos jede Regel zugeordnet hat.

Der Lauf lässt sich beliebig wiederholen. Fotos, die schon mit einer Stufe verknüpft sind, fasst er nicht an, gleich ob die Verknüpfung vom Import, von Hand oder aus einem früheren Lauf stammt. Eine Korrektur von Hand bleibt deshalb erhalten. Er entfernt alle Verknüpfungen, deren Datei es nicht mehr gibt, auch von Hand angelegte. Ist der Fotoordner nicht erreichbar oder enthält er keine Fotos, ändert der Lauf nichts. Verknüpfungen auf ein nicht angeschlossenes Laufwerk bleiben unter Windows erhalten. Eine von Hand entfernte Verknüpfung kehrt beim nächsten Lauf nur zurück, wenn das Foto danach mit keiner Stufe mehr verknüpft ist.

## Entwicklung

Benötigt werden Node.js ab 22.12, npm, Rust und die nativen Voraussetzungen für Tauri 2. Die Oberfläche verwendet React, TypeScript, Fluent UI React v9 und MapLibre GL JS. Alle Befehle ab Projektwurzel.

```sh
cd app
npm ci
npm run check
npm test
npm start
```

`npm start` öffnet die Desktop-App mit dem lokalen Vite-Server. Die Entwicklungs-App verwendet dieselbe Datenbank wie die gepackte App. Für Tests erzeugt Rust separate temporäre Datenbanken. Der Bestandstest läuft, wenn die lokale ODS-Datei vorliegt.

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

Die Ausgabe liegt unter `app/src-tauri/target/release/bundle/`. [Prüfprotokoll](design-qa.md) und [Designentscheidungen](research/00-zusammenfassung.md).

### Pipeline, Release und Updates

[`.github/workflows/app.yml`](.github/workflows/app.yml) prüft jeden Push auf `main` und jeden Pull Request, der `app/` ändert: Formatierung, Lint, Typen, Tests, `cargo fmt` und `clippy`. Gebaut wird nur beim manuellen Start (Bundles als Artefakte am Lauf) und bei einem Tag. Ein Release entsteht aus einem Tag. Vorher die Version in `app/src-tauri/tauri.conf.json` anheben, dann:

```sh
git tag v0.2.0
git push origin v0.2.0
```

Der Lauf bricht ab, wenn der Tag nicht zur Version passt. Er baut den Windows-Installer und die macOS-App, signiert die Update-Pakete und hängt sie samt `latest.json` ([`updater-manifest.mjs`](app/scripts/updater-manifest.mjs)) an das Release. Ein Bindestrich im Tag (`v0.3.0-beta.1`) macht daraus eine Vorabversion. Die erreicht keine installierte App, denn die liest `releases/latest/download/latest.json` (`plugins.updater.endpoints`).

Das Update übernimmt `tauri-plugin-updater` in Rust (`check_update` und `install_update` in [`main.rs`](app/src-tauri/src/main.rs)). Es prüft jedes Paket gegen `plugins.updater.pubkey`. Der private Schlüssel liegt in `~/.tauri/mineraldb.key`, das Passwort daneben in `mineraldb.key.password`, beides außerdem in den Repository-Secrets `TAURI_SIGNING_PRIVATE_KEY` und `TAURI_SIGNING_PRIVATE_KEY_PASSWORD`. **Den Schlüssel sicher aufheben: Geht er verloren, kann keine installierte App mehr aktualisiert werden.** Die Update-Pakete schaltet erst `--config src-tauri/tauri.updater.conf.json` ein, ein lokales `npm run tauri build` braucht den Schlüssel deshalb nicht.

Testen lässt sich das Update nur mit zwei echten Releases: eins installieren, das nächste veröffentlichen, die installierte App starten. `npm start` spielt nichts ein.
