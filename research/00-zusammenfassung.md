# Mineraliensammlung – Stand nach Research und Design-Studie (14.12.2026)

Details: [01-framework.md](01-framework.md), [02-domain.md](02-domain.md). Beide Berichte entstanden vor dem Datensatz und vor den Entscheidungen unten. Wo sie abweichen (Svelte, Offline-Kacheln, generische Feldliste), gilt dieses Dokument. Design: `../design/fluent/` (`mockups.figcraft`, Bilder in `out/`).

## Stand der Umsetzung am 15.12.2026

[Erste Desktop-Version, Start und Sicherung](../README.md). Die Bilder unter `design/fluent` dokumentieren den Entwurf vom 14.12. Die App verwendet echte Fotoverknüpfungen. Die Karte wertet alle Fundorttexte lokal aus und zeigt 19.354 Stufen in 25 geschätzten Fundgebieten. Manuell gespeicherte Koordinaten haben Vorrang. Bei Doppelnummern ist die Warnung mit Bestätigung maßgeblich.

## Entschieden

| Thema | Entscheidung |
|---|---|
| Geräte | Ein Hauptrechner, zweites Gerät nur Backup/Wiederherstellung. Kein Sync. |
| Karte | Online-Kacheln (OpenStreetMap), Marker und Daten lokal. |
| Import | Automatisch bereinigen: Werte auf saubere Felder verteilen. |
| Nutzung | Erfassen und Stöbern gleich wichtig. |
| Design | Microsoft Fluent 2 (Web-Kit, in der App Fluent UI React v9), hell und dunkel umschaltbar, Schrift in drei Stufen, Standard „groß“. Richtung B „Werkbank“ verworfen. |
| Technik | Tauri 2 + React, Rust-Backend mit `rusqlite` (FTS5), MapLibre GL JS. React war im Bericht 01 nicht näher geprüft (Version, Virtualisierungsbibliothek offen). |
| Hauptrechner | Vater: Windows 11. Entwicklung auf macOS. |
| Währung | Jeder Wert trägt seine Währung. Altwerte bleiben DM, neue Einträge in Euro. |
| Design-Werkzeug | FigCraft-CLI (`/Applications/FigCraft.app/Contents/MacOS/figcraft-cli`) mit dem Fluent-2-Web-Kit, Skript `design/fluent/build.py`. |
| Ansichten | Sammlung, Stufe, Neue Stufe, Fotos, Fundstellenkarte, Einstellungen. Die Auswertung ist gestrichen (Rückmeldung 14.12.2026). |
| Titelleiste | Eigene Titelleiste in der Farbe der Navigation (Muster Teams/Outlook). |
| Liste | Nummer als erste Spalte, aufsteigend in Katalogreihenfolge. Fotos nur als Symbol in der Zeile, keine Vorschaubilder. |
| Fotos (15.12.) | Original am bisherigen Ort lassen und Pfad speichern. Später einen aktualisierbaren Index über Ordner und Dateinamen mit A-Code als Suchmerkmal ergänzen. |
| Doppelte Nummer (15.12.) | Bei neuer oder geänderter Nummer warnen und nach Bestätigung speichern. Die interne ID bleibt eindeutig. |

## Technik (entschieden: Tauri 2 + React, Abwägung zur Nachvollziehbarkeit)

Der Framework-Bericht (01) entstand, bevor „Online-Kacheln“ und „ein Hauptrechner“ feststanden. Sein Hauptargument für Tauri gegenüber Dioxus waren Offline-Kacheln (Range-Requests für PMTiles). Das entfällt. Neu bewertet nach dem, was jetzt zählt:

| Option | UI-Code | Tabelle mit 35.405 Zeilen | Karte | Installer | Risiko |
|---|---|---|---|---|---|
| Tauri 2 + Svelte 5 | TypeScript, Rust nur im Backend | fertige Virtualisierung aus dem JS-Ökosystem | MapLibre GL JS direkt, Clustering eingebaut | NSIS, Updater-Plugin, erprobt | Tauri 3 in Alpha |
| Dioxus 0.7 Desktop | Rust, Darstellung per CSS in der Webview | Virtualisierung unverifiziert | MapLibre über `eval` | `dx bundle`, unverifiziert | 0.8 bricht API |
| Tauri 2 + Leptos | Rust (WASM), Tauri-Backend | Virtualisierung per JS-Interop oder selbst | MapLibre per JS-Interop | wie Tauri | zwei Welten zu verbinden |
| egui/eframe | Rust, nativ | selbst | `walkers`, Clustering selbst | selbst | Entwurf B ist so nicht umsetzbar |

Die frühere Empfehlung zugunsten von Svelte wurde durch die Entscheidung für Fluent UI React v9 abgelöst. Die erste Version verwendet Tauri 2, React, rusqlite und FTS5.

## Der Datensatz (`dataset/mineral_data_german_211119.json`)

35.405 Stufen, 12 Textspalten, Stand 19.11.2021.

| Spalte | gefüllt | Befund |
|---|---|---|
| A_Code | 35.399 | 785 Nummern mehrfach vergeben (betrifft 1.599 Stufen), 6 leer, 91 Kürzel am Anfang. Aufbau unklar (Frage an Vater). Taugt nicht als Primärschlüssel. |
| Name | 35.395 | 2.649 verschiedene. Quarz 8.348 (23,6 %). |
| Paragenese | 12.823 | Kommagetrennte Liste, als n:m-Beziehung zu Mineralen importierbar. |
| Fundort | 35.377 | 7.288 verschiedene Freitexte (ohne Leerzeichen am Rand; roh 7.293), Hierarchie von klein nach groß, uneinheitlich („Pfalz“ / „Rheinland-Pfalz“). |
| Ausbildung | 27.120 | Freitext, enthält auch Provenienz („ex. Coll. …“) und Maße („51 mm x 22 mm“). |
| Funddatum | 199 | Meist Zahlen ohne Datumsbezug. |
| Kaufdatum | 1.769 | Überwiegend Händler oder Vorbesitzer, teils mit Jahr. |
| Tauschdatum | 632 | Tauschpartner, teils mit Jahr. |
| Kauf_Tauschpreis | 1.384 | „20.-“, „10“. |
| Wert_DM | 6.362 | 6.103 reine Zahlen, Rest Text wie „WH 5“. |
| Fotolink1/2 | 6.652 / 10 | Mehrere Dateinamen ohne Trenner und Endung, keine Pfade. Echte absolute Pfade stehen nur in der Original-OpenOffice-Datei. Bis dahin braucht die App eine Einstellung „Fotoordner“. |

Folgen für das Schema:
- Eigene interne ID, `A_Code` als Textfeld mit Warnung bei Dubletten.
- Tabelle `fundort` (7.288 Zeilen) mit Originaltext, zerlegten Ebenen und optionalen Koordinaten. Stufen verweisen darauf.
- Erwerb als `art` (Kauf, Tausch, Eigenfund), `quelle`, `jahr`, `preis`. Aus den drei alten Spalten abgeleitet.
- Altwerte, die sich nicht sicher zuordnen lassen, landen in einem Feld `import_rest`. Sonst verliert „Automatisch bereinigen“ Daten.
- Fotos: eigene Tabelle, mehrere je Stufe, Import aus der Originaldatei.

## Größter Aufwandsblock: Fundorte verorten

Keine einzige Koordinate im Bestand. Die Karte braucht daher einen eigenen Arbeitsablauf „Fundorte verorten“: Vorschlag per Geocoding (Nominatim-Regeln beachten, GeoNames-Abzug als Alternative), Bestätigen oder Korrigieren von Hand, Fortschrittsanzeige. Gezählt: die 100 größten Fundorte decken 13.303 Stufen (37,6 %), die 500 größten 21.967 (62,0 %). Der Rest verteilt sich auf 6.788 kleine Fundorte. Vollständige Verortung ist also Arbeit für Monate, nicht für einen Abend.

## Gestaltung: Microsoft Fluent 2

Richtung B „Werkbank“ (eigene Formen, gezeichnet) ist verworfen: Sie wirkte selbst wie AI-Slop (Rückmeldung 14.12.2026: Layout, Look und Stil). Neu gilt:

- Bedienelemente sind Instanzen aus dem offiziellen Kit „Microsoft Fluent 2 Web“ (Figma Community, `design/kit/fluent2-web.fig`), Farben sind Kit-Tokens (Modus Light/Dark), Text nutzt Kit-Textstile. Eigenes: Layout-Rahmen, Fotos, Karte und Behelfe. Die Flächen in Stufe, Neue Stufe und Einstellungen sind eigene Rahmen mit Tokens und Schatten der Kit-Card; die Fotogalerie nutzt echte Card-Instanzen. Die Titelleiste ist die des WinUI-Kits, umgefärbt. Der Sortierpfeil „aufsteigend“ ist der gedrehte 12-px-Pfeil des Kits (das Kit hat keinen nach oben). Korrigiert an Kit-Instanzen: Das Schließen-Symbol der Suche ist im Kit ausgeblendet und fest dunkelgrau, es wird eingeblendet und bekommt die Token-Farbe; Radio-Beschriftungen wachsen mit dem Text (im Kit feste 33 px); der Text der Hinweisleiste bekommt Body 1 und die Token-Farbe (im Kit fest grau, also ohne Dunkelmodus).
- Icons: Fluent System Icons (MIT), 20 px regular/filled, `design/fluent/icons/`.
- In der App: `@fluentui/react-components` (v9) und `@fluentui/react-icons`. Dieselben Tokens, also hell/dunkel ohne Eigenbau.
- Schrift: Segoe UI Variable (Systemschrift von Windows 11), wird nicht mitgeliefert. In den Mockups ersetzt die auf dem Mac installierte „Segoe UI Variable Static Text“ das „Segoe UI“ des Kits (Lizenz der Microsoft-Designer-Schriften: nur für Entwürfe für Microsoft-Plattformen, keine Weitergabe). Endgültige Prüfung am Windows-Rechner des Vaters. `design/kit/fluent2-web-segoe.figcraft` ist das Kit mit dieser Ersetzung, einmal von Hand erzeugt; das Rezept steht in `design/fluent/build.py`.
- Daten in den Mockups sind echte Ausschnitte: Die Liste zeigt die ersten Treffer der Suche „Menzenschwand“ (89) in Katalogreihenfolge, nicht ausgesuchte Zeilen. Fotos sind Platzhalter derselben Mineralart (`design/fluent/img/CREDITS.txt`).
- Karte: OpenFreeMap (Stile positron/dark). CARTO braucht einen API-Schlüssel. Die Fundstellenkarte nimmt an, dass die 500 größten Fundorte verortet sind (21.967 Stufen, 62 %). Eingezeichnet sind nur die 21 Fundgebiete, die über Stichwörter im Fundort erkannt werden (268 dieser Fundorte, 14.880 Stufen). Die übrigen 232 (7.087 Stufen) fehlen im Bild; die meisten liegen außerhalb des Ausschnitts (Italien, Kanada, Brasilien, Namibia …), etwa 1.300 Stufen aus Deutschland, der Schweiz und Österreich lägen darin.

## Fragen aus der Studie und ihr Stand

0. **Fotoablage entschieden.** Verknüpfungen sind der Standard. Die Originaldateien müssen separat gesichert werden.
1. Original-OpenOffice-Datei fehlt noch (für Fotopfade und den Stand nach 2021). Bis dahin Import nur aus dem JSON, ohne Fotos.
2. Bedeutung des `A_Code` (Kürzel und die drei Zahlen) – Frage an den Vater.
3. Smart App Control auf dem Windows-11-Rechner des Vaters prüfen: es kann einen unsignierten Installer ganz blockieren.
4. Summen über gemischte Währungen (nur noch für einen Wertbericht, siehe 8): getrennt ausweisen oder mit 1,95583 umrechnen.
5. Mockup-Fotos sind Platzhalter von Wikimedia Commons (`design/fluent/img/CREDITS.txt`), nicht aus der Sammlung.
6. Kartenpositionen der Fundgebiete im Entwurf sind geschätzt. Die Zahlen je Gebiet sind echte Zählungen, gruppiert über die Stichwörter in `design/fluent/prep.py`.
7. „Nächste freie Nummer“ (für das Formular „Neue Stufe“) setzt voraus, dass die letzte Zahl des `A_Code` eine laufende Nummer ist. Unbestätigt.
8. Welche Zusatzfunktionen in Version 1 kommen (Liste in 02, Abschnitt 5): Etikettendruck, PDF-Katalog, Mindat-Link, Wertbericht … Statistiken entfallen mit der Auswertung.
9. Schriftstufe „groß“ (14 px = Fluent Body 1) am Monitor des Vaters prüfen: Sammlung und Stufe in 100 % ansehen lassen.
10. Mockups auf dem Windows-Rechner ansehen (echte Segoe UI Variable statt Mac-Ersatz).
11. Eigene Titelleiste in Tauri: Fenster ohne System-Titelleiste, eigener Ziehbereich, eigene Fensterknöpfe. Snap-Layouts unter Windows 11 und die Darstellung unter macOS früh prüfen.
12. **Doppelte Nummer entschieden.** Warnen und nach Bestätigung speichern. Der frühere Entwurf mit gesperrtem Speichern ist überholt.

## Entwürfe Fluent 2

`design/fluent/out/`: Sammlung, Stufe (Detail), Neue Stufe, Fotos, Fundstellenkarte, Einstellungen, je hell und dunkel. Neu bauen: `python3 -I design/fluent/build.py` (alle sechs, etwa 15 Minuten) oder mit Namen einzelner Ansichten (`sammlung detail neu fotos karte einstellungen`); dann enthält `mockups.figcraft` nur diese, zum Schluss also immer alle bauen. Die Kartenbilder in `design/fluent/img/` entstehen aus `design/fluent/map/karte.html` mit `map/shot.mjs` (puppeteer-core und Chrome, Seite über einen lokalen Webserver laden). Verworfene Runden: `design/out/` (A, B, C) und `design/out_b/` (Werkbank).
