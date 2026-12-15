# Prüfung der ersten Desktop-Version

Stand 15.12.2026  
final result: passed

## Umfang

Verglichen wurden die Entwürfe aus `design/fluent/out` mit der gebauten Oberfläche bei 1440 × 900. Der Browser-Skill war nicht verfügbar (Browser plugin not available). Der automatisierte Lauf verwendete die bestehende Playwright-Bibliothek mit Chrome, dem gebauten Frontend unter dem lokalen Testnamen `http://mineral.test/` und einer temporären Kopie der SQLite-Daten über einen lokalen Rust-Testprozess. Keine Bereitstellung im Netz. Zusätzlich wurde die native Mac-App mit dem echten Bestand unter `tauri://localhost/` geprüft.

| Prüfung | Beobachtung |
|---|---|
| Start und Suche | Titel, Navigation, Daten und Tabelle sichtbar. „Menzenschwand“ liefert 89 von 35.405 Stufen in Katalogreihenfolge. Kein Fehler-Overlay. |
| Entwurf und Darstellung | Titelleiste, 260 px Navigation, 45 px Zeilen, durchgehende Linien, Fotosymbol, rechtsbündige Werte. Die Fundortspalte wurde für die Mac-Schrift verbreitert. Lange Texte haben einen Tooltip. |
| Stufe | Filter auf Deutschland und Fluorit, Detail einer Stufe, Beschreibung und DM-Betrag mit Euro-Anzeige. Die Mac-App öffnete zusätzlich die 630 Stufen der Grube Clara und die Polybasit-Detailseite. |
| Neue Stufe | Doppelte Nummer bestätigt, neue Stufe mit 1,50 € angelegt, Nummer geändert und nach Neuladen genau einen Treffer gefunden. Alles in einer Testkopie. Der erste Dialog verbarg anschließend die App vor Screenreadern. Nach Wechsel zu einem nativen modalen Dialog war „Bearbeiten“ wieder als Schaltfläche erreichbar. |
| Darstellung | Dunkel und Sehr groß bleiben nach Neuladen aktiv. Bei 860 × 625 bleibt die Navigation über Symbole verfügbar, die Tabelle scrollt horizontal. Der Test erreichte das Listenende. |
| Fundorte | In der Testkopie einen Ort mit Dezimalkomma verortet. Nach Neuladen 89 zugehörige Stufen. Die Koordinatenfelder passten nach der Korrektur nebeneinander. Der MapLibre-Worker ist jetzt Bestandteil beider Pakete. Die Mac-App lud OpenFreeMap und wechselte von einem Ort zur Sammlung. |
| Zahlen auf der Karte | 19.354 Stufen in 25 Gebieten erkannt. Beim Verorten von Menzenschwand sank der Schwarzwald von 1.329 auf 1.240 Stufen, der neue Punkt zeigte 89. Nach Entfernen der Koordinaten waren es wieder 1.329. Bei 860 × 625 öffnete ein zusammengefasster Punkt 807 Fundorte mit 8.105 Stufen. Die Summe aller sichtbaren Kreise in der Übersicht blieb gleich. |
| Fotos | Leere Galerie mit Erklärung der 6.652 Alteinträge. Dateiauswahl öffnet sich auf dem Mac. Ein Rust-Test verknüpft eine lokale Bilddatei, lädt Vorschau und Bild nach erneutem Öffnen und entfernt nur den Verweis. |
| Konsole | Keine unbehandelten JavaScript-Fehler im letzten Durchlauf. MapLibre meldete vereinzelt fehlende Stilsymbole für Waldmuster und Kreise. Karten und Positionsmarker wurden angezeigt. Beim Ansichtswechsel wurden noch laufende Kachelanfragen abgebrochen. |

## Bewusste Unterschiede und offene Prüfungen

Der Erstimport wird nur bei leerer Datenbank angeboten. Die neue Regel für Doppelnummern ersetzt die Sperre. Der App fehlen die Originalfotos und Koordinaten der Sammlung. Sie zeigt die ungefähre Lage erkannter Gebiete in Blau und manuell gespeicherte Fundorte in Grün. Die Schätzungen werden nicht gespeichert. Der aktualisierbare Fotoindex folgt später.

Fünf Rust-Tests einschließlich Vergleich aller ursprünglichen Datensätze, Bestätigung von Doppelnummern, Verknüpfungen, Sicherung und Wiederherstellung bestanden. TypeScript, Vite, Clippy und beide Plattform-Builds liefen durch. Die ZIP wurde auf Integrität geprüft. Die Mac-App lief auf Apple Silicon. Windows 11, Snap-Layouts, Drucker, Fotogalerie mit dem vollständigen Fotoarchiv sowie die Wiederherstellung über den nativen Dateidialog auf dem Zielgerät bleiben zu prüfen.
