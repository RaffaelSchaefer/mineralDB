# <img src="app/public/crystal-journey.svg" width="40" alt=""> Crystal journey

Crystal journey verwaltet deine Mineraliensammlung lokal auf deinem Rechner. Unter [Releases](https://github.com/RaffaelSchaefer/mineralDB/releases/latest) liegen die DMG für Macs mit Apple Silicon und der Installer für Windows 11 x64. Die App sucht beim Start nach einer neuen Version und spielt sie auf Knopfdruck ein. Die Programme enthalten weder die Sammlungsdatei noch Beispielbilder.

## Ausprobieren

Nach dem Import der Tabelle `Mineraliensammlung 047 2026.ods` enthält die Sammlung 55.671 Stufen. Öffne die App und suche nach **Menzenschwand**. Die 99 Treffer lassen sich über **Filter hinzufügen → Mineral** weiter eingrenzen. Ein Klick auf eine Zeile öffnet die Details. Unter **Originaldaten des Imports** stehen alle zwölf ursprünglichen Felder, auch nach späteren Änderungen.

Auf Windows den Installer (`…-setup.exe`) ausführen. Er ist unsigniert, SmartScreen fragt deshalb nach („Weitere Informationen“, „Trotzdem ausführen“), und lädt WebView2 bei Bedarf nach. Auf dem Mac die App aus der DMG nach „Programme“ ziehen. Sie ist nur ad-hoc signiert und nicht notarisiert: Beim ersten Start blockiert macOS sie, freigeben geht unter Systemeinstellungen, Datenschutz & Sicherheit, „Trotzdem öffnen“. Die Version 0.1.0 (ZIP bzw. kopierte App) kann sich noch nicht selbst aktualisieren, sie wird einmal von Hand durch ein Release ersetzt. Die Sammlung bleibt dabei erhalten.

**Umstieg auf Crystal journey** – Die App öffnet die bisherige Sammlung automatisch. Unter Windows kann die alte Version installiert bleiben. Starte künftig **Crystal journey** über das Startmenü. Wenn du die alte Version deinstallierst, behalte die App-Daten, da beide Versionen dieselbe Sammlung verwenden. Auf dem Mac kann die aktualisierte App im Finder noch den alten Dateinamen tragen.

Auf einem neuen Rechner gibt es zwei Möglichkeiten.

- Falls die Sammlung schon bearbeitet wurde, auf dem bisherigen Rechner unter **Einstellungen → Jetzt sichern** eine SQLite-Sicherung erstellen. Auf dem Zielgerät **Ohne Import starten** wählen und die Sicherung unter **Einstellungen → Wiederherstellen** öffnen.
- Für den ursprünglichen Stand beim ersten Start **Tabelle auswählen** und die Datei `Mineraliensammlung 047 2026.ods` öffnen. Die App prüft die Tabelle lokal und zeigt die Anzahl der Stufen und Fotoverweise an. Erst **Sammlung importieren** schreibt die Daten. Solange die Sammlung leer ist, lässt sich die Einrichtung auch über **Sammlung importieren** oder **Einstellungen → Daten → ODS importieren** öffnen.

**Fotos beim Import** – Die Fotopfade aus der Tabelle und der Fotoindex sind unabhängig voneinander. Mit **Pfade übernehmen** prüft die App relative und absolute lokale Pfade sowie `file:`-Links. Die Vorschau zeigt, wie viele Fotos erreichbar sind. **Pfade überspringen** lässt diese direkte Verknüpfung aus. Die Angaben aus der Tabelle bleiben in den Originaldaten erhalten.

**Fotoordner für den Index** – Wählst du einen Ordner, durchsucht die App ihn nach dem Import samt Unterordnern und [ordnet Fotos anhand der Dateinamen zu](#fotoindex). Das gilt auch, wenn du die Pfade überspringst oder die Tabelle keine erreichbaren Bilder enthält. Der Ordner darf an einer anderen Stelle liegen und anders aufgebaut sein. Kann der Index nicht erstellt werden, bleiben die importierten Stufen erhalten. Unter **Einstellungen → Fotos** kannst du den Lauf erneut starten.

Hast du den alten Ordner `Fotodatenbank` mit seinen Unterordnern verschoben, kannst du bei **Pfade übernehmen** zusätzlich den Ordner in den Pfaden ersetzen lassen. Bei Auswahl von `D:\Fotos` sucht die App dann etwa `../../Fotodatenbank/Quarz/A1.jpg` unter `D:\Fotos\Quarz\A1.jpg`. Die Fotodateien bleiben an ihrem Speicherort.

Es gibt keinen Abgleich zwischen Geräten. Bearbeite die Sammlung immer auf einem Hauptrechner. Sichere die Datenbank und die Fotodateien regelmäßig auf einem anderen Laufwerk. Sicherungen enthalten private Sammlungsdaten im Klartext.

## Bedienung

Nach der ersten Einrichtung zeigt dir ein kurzes Tutorial direkt in der Sammlung, wie du Stufen anlegst und findest, Fotos öffnest, Fundorte markierst und deine Daten sicherst. Du kannst es mit **Überspringen** oder **Esc** beenden und über **Einstellungen → Erste Schritte → Tutorial starten** jederzeit wiederholen.

- **Sammlung und Fotos durchsuchen.** Strg+F bzw. ⌘F springt zur Suche. Sie durchsucht Nummer, Mineral, Paragenese, Fundort, Ausprägung und Erwerb (Art, Quelle, Jahr), auch nach Wortteilen. Bei `Silber Gold` müssen beide Wörter vorkommen. Für die Relevanz zählt die Reihenfolge der genannten Felder. Innerhalb eines Felds steht das ganze Wort vor dem Wortanfang und dem Wortteil. Die App hebt die passenden Textstellen in der Trefferliste und in den Details hervor.
- **Ein- und ausschließen.** Gib `+ Silber + Gold - Quarz` ein und drücke Enter. So findest du Stufen mit Silber oder Gold, die keinen Treffer für Quarz enthalten. `- Grube Clara` schließt die ganze Wortgruppe aus. Bindestriche innerhalb einer Nummer bleiben erhalten. Für wörtliche Eingaben mit abgesetzten Vorzeichen verwende Anführungszeichen, etwa `"Hst-Ag-5 -1-1"`.
- **Filter hinzufügen.** Wähle neben einem Vorschlag **+ Einschließen** oder **− Ausschließen**. „Volltext enthält Silber“ findet auch „Quecksilber“. „Mineral ist Silber“ trifft nur den genauen Namen. Mehrere Plus-Werte im selben Feld sind Alternativen, verschiedene Felder gelten gemeinsam. Klicke auf das Vorzeichen zum Wechseln, auf den Wert zum Bearbeiten oder auf × zum Entfernen.
- **Paragenese und Ausprägung** stehen in der Tabelle und in den Details. Unter **Filter hinzufügen** kannst du für beide Felder einen Text eingeben, einen Vorschlag wählen oder nach „Ohne Angabe“ filtern. „Paragenese enthält Quarz“ findet zum Beispiel „Pyrit, Quarz“ und „Rauchquarz“. Die Ausprägung entspricht der Spalte „Ausbildung“ in der ODS- und CSV-Datei.
- **Sortieren und exportieren.** Die Überschriften sortieren die Liste, ohne Suche zuerst nach Nummer in natürlicher Reihenfolge. „Nach Relevanz sortieren“ hinter dem „…“ der Kopfzeile führt zur Relevanz zurück. Erwerb und Wert liegen nicht offen, sondern in der Liste und in der Stufe hinter „…“. Das „…“ in der Kopfzeile sortiert danach. Kästchen wählen Stufen für den CSV-Export aus. Ohne Auswahl exportiert die App alle Treffer. Die CSV ist ein Tabellenauszug. Für einen Umzug die SQLite-Sicherung verwenden.
- **Nach Fotos filtern und sortieren.** Wähle neben dem Suchfeld „Mit Foto“ oder „Ohne Foto“. Ein Klick auf das Fotosymbol in der Kopfzeile zeigt Stufen mit sichtbaren Bildern zuerst, ein zweiter die Stufen ohne Bild. Innerhalb beider Gruppen gilt die natürliche Nummernfolge. Ein alter Fotoverweis allein zählt als „Ohne Foto“.
- **Durch Treffer blättern.** In den Details führen → und ↓ zur nächsten Stufe, ← und ↑ zur vorherigen. Die Reihenfolge folgt der gefilterten und sortierten Tabelle oder Fotogalerie. Über die seitlichen Maustasten oder Alt+← und Alt+→ wechselst du zwischen besuchten Ansichten. Zurück führt aus den Details direkt zur Trefferliste.
- **Stufen löschen.** Öffne die Stufe, wähle **Löschen** und bestätige mit **In den Papierkorb**. Dort siehst du das Löschdatum und kannst die Stufe mit allen Originaldaten und Fotoverknüpfungen wiederherstellen. Nach drei Kalendermonaten entfernt die App sie endgültig. Sie prüft die Fristen beim Start, beim Öffnen des Papierkorbs, nach dem Einspielen einer Sicherung und im laufenden Betrieb stündlich. Die Fotodateien bleiben erhalten.
- **Neue Stufe** benötigt einen Mineralnamen. Ist die Nummer (A-Code) schon vergeben, steht die zugehörige Stufe direkt unter dem Feld. Mit „Trotzdem speichern“ kannst du die Nummer erneut verwenden. Beide Stufen bleiben getrennt. Beim Bearbeiten einer historischen Dublette darf die Nummer unverändert bleiben. Neue Werte sind in Euro, Altwerte in DM. Die zusätzliche Euro-Anzeige ist abschaltbar.
- **Vorschläge beim Anlegen und Bearbeiten** kommen aus deiner Sammlung. Für Mineral, Fundort, Paragenese und Quelle beginnt die Liste alphabetisch. Sobald weitere Angaben zu gespeicherten Stufen passen, stehen die häufigsten Werte aus den am besten passenden Stufen oben. Ein Klick auf „Meintest du …?“ übernimmt die Schreibweise. Bei mehreren Mineralen in der Paragenese ersetzt die App nur den letzten Eintrag nach Komma oder Semikolon. Mit Tab bleibt die eigene Eingabe stehen.
- **Hinweise im Formular** markieren ein Jahr in der Zukunft, ungewöhnlich hohe Werte und auffällige Maße in „Ausprägung“. Bei Angaben wie „51 mm × 22 mm“ oder „4 × 3 cm“ prüft die App jedes Maß. Sie weist auf Werte über 30 cm sowie auf null und negative Maße hin. Für den Wert der Stufe braucht die App mindestens 20 positive Vergleichswerte. Sie rechnet DM in Euro um und warnt oberhalb des Zehnfachen des 95. Perzentils. Du kannst die Stufe trotz dieser Hinweise speichern.
- **Fotos** zeigt Stufen mit sichtbaren Fotos. Einen ganzen Ordner ordnet „Fotos zuordnen“ in den Einstellungen zu, siehe [Fotoindex](#fotoindex). In der Stufe über „Foto hinzufügen“ lokale JPEG-, PNG- oder WebP-Dateien wählen. Die Verknüpfung speichert den absoluten Pfad. Entfernen einer Verknüpfung lässt die Datei unangetastet. Beim Umzug die Originale separat mitnehmen. Ändert sich der Pfad, muss das Foto neu verknüpft werden. In der Tabelle steht das Fotosymbol für sichtbare Bilder und das Kettensymbol für einen Fotoverweis ohne sichtbares Bild.
- **Fotos vergrößern.** Klicke in der Galerie oder in den Details auf ein Bild. In der Großansicht wechselst du mit ← und → zwischen den Fotos der Stufe. Esc oder ein Klick auf den abgedunkelten Hintergrund schließt die Ansicht. Zum Öffnen der Stufe klicke in der Galerie auf den Namen unter dem Bild oder in der Großansicht auf „Stufe öffnen“.
- **Favoriten.** Mit dem Stern markierst du ein Foto als Favorit. Favoriten stehen in der Stufe vorn. Die Galerie zeigt Stufen mit Favoriten zuerst und verwendet jeweils den ersten sichtbaren Favoriten als Vorschaubild.
- **Fotos ausblenden.** Über das Augensymbol blendest du ein Foto aus. Der Fotofilter und der CSV-Export berücksichtigen nur sichtbare Bilder. Unter **Einstellungen → Fotos → Ausgeblendete Fotos anzeigen** kannst du alle Bilder auf diesem Gerät anzeigen und einzelne über „Einblenden“ wieder dauerhaft sichtbar machen. Die Sicherung enthält alle Verknüpfungen samt Markierungen. Die Originaldateien bleiben unverändert.
- **Stufen nach Land anzeigen.** Unter **Fundstellenkarte → Länder** siehst du die Zahl der Fundorte und Stufen je Land. Suche ein Land und klicke auf die Zeile, um alle zugehörigen Stufen in der Sammlung zu sehen. Auch die Detailansicht einer Stufe und der ausgewählte Fundort auf der Karte bieten diesen Link, wenn das Land bekannt ist.
- **Fundstellenkarte** zeigt die Zahl der Stufen pro Punkt. Blaue Kreise stehen für die ungefähre Lage von Fundgebieten, grüne für gespeicherte Fundorte. Bei wenig Platz zeigt ein Kreis die Summe mehrerer Punkte. Ein Klick zoomt hinein und öffnet die zugehörigen Fundorte rechts.
- **Einstellungen** enthält Darstellung, Schriftgröße, Währungsanzeige und manuelle Sicherung. Die Wiederherstellung überprüft die gewählte Sicherung und legt vorher eine Sicherheitskopie neben der aktiven Datenbank an. Die Einstellung der Anzeige bleibt pro Gerät lokal. Strg bzw. ⌘ und Plus oder Minus ändern die Schriftgröße.

## Fundorte verorten

Bei fehlenden Koordinaten erkennt die App Fundgebiete, Bundesstaaten, Provinzen und Länder anhand des Fundorttexts und der Länderangabe. So erhalten 54.154 der 55.671 Stufen aus der ODS-Tabelle eine ungefähre Position in 224 Gebieten in 109 Ländern. Die übrigen Fundorte lassen sich über die Suche von Hand verorten. Gespeicherte Koordinaten haben Vorrang. Geschätzte Positionen werden nie in der Datenbank gespeichert.

Die Positionen für [Länder](https://www.naturalearthdata.com/downloads/10m-cultural-vectors/10m-admin-0-countries/) und ausgewählte [Verwaltungsgebiete](https://www.naturalearthdata.com/downloads/10m-cultural-vectors/10m-admin-1-states-provinces/) stammen aus Natural Earth 1:10m, Version 5.1.1. Die benötigten Daten sind in der App enthalten.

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

Der Lauf lässt sich beliebig wiederholen. Fotos, die schon mit einer Stufe verknüpft sind, fasst er nicht an, gleich ob die Verknüpfung vom Import, von Hand oder aus einem früheren Lauf stammt. Eine Korrektur von Hand bleibt deshalb erhalten. Er entfernt bei aktiven Stufen alle Verknüpfungen, deren Datei es nicht mehr gibt, auch von Hand angelegte. Verknüpfungen im Papierkorb bleiben bis zur endgültigen Löschung reserviert. Ist der Fotoordner nicht erreichbar oder enthält er keine Fotos, ändert der Lauf nichts. Verknüpfungen auf ein nicht angeschlossenes Laufwerk bleiben unter Windows erhalten. Eine von Hand entfernte Verknüpfung kehrt beim nächsten Lauf nur zurück, wenn das Foto danach mit keiner Stufe mehr verknüpft ist.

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
