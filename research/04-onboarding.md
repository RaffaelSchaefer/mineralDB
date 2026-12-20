# Crystal journey beim ersten Start

**Entwurf für eine einzelne Einrichtungsseite** · 20.12.2026

Wer schon eine .ods Tabelle hat, kann die Sammlung beim ersten Start einrichten und entscheiden, ob die App die darin verlinkten Fotos gleich zuordnet. Alle Dateien bleiben auf dem Rechner. Die App verändert weder die Tabelle noch die Bilder.

## Die Seite

Die Titelleiste bleibt sichtbar. Die Seite nutzt die ganze Fensterbreite ohne seitliche Navigation. In der Mitte steht ein einspaltiges Formular mit höchstens 720 px Breite im bestehenden Fluent-Design.

**Willkommen bei Crystal journey**

Wähle deine .ods Tabelle aus. Die App liest die Datei lokal und lässt deine Fotos an ihrem Speicherort.

1. **.ods Tabelle** · „Tabelle auswählen …“ öffnet den Dateidialog für `.ods`. Nach der Auswahl erscheinen Dateiname, Zahl der Stufen und Zahl der Fotoverweise sowie „Ändern …“. Die App prüft die Tabelle, bevor sie Daten speichert.
2. **Fotoordner (optional)** · „Ordner auswählen …“ öffnet den Ordnerdialog. Dazu der Hinweis „Wähle den Ordner mit deinen Fotos und Unterordnern.“ Den vollständigen Pfad anzeigen und „Ordner ändern …“ und „Auswahl aufheben“ anbieten. Ein bereits hinterlegter Ordner ist vorausgewählt. Das Aufheben der Auswahl gilt für diesen Import und löscht keine frühere Einstellung.
3. **Möchtest du die Fotopfade aus deiner .ods Tabelle gleich übernehmen?** Diese Frage erscheint, sobald die Tabelle Bildverweise enthält. Die beiden Optionen haben keine Vorauswahl.
   - **Ja, Fotos jetzt verknüpfen.** Die Fotos bleiben an ihrem Speicherort. Crystal journey speichert nur die Pfade zu gefundenen Bildern.
   - **Nein, nur Stufen importieren.** Einen gewählten Fotoordner merkt sich die App für später. Du kannst Fotos unter „Einstellungen → Fotos“ zuordnen.

**„Sammlung importieren“** wird aktiv, sobald die Tabelle gültig und die Fotofrage beantwortet ist. Bei „Ja“ muss die Prüfung mindestens ein Bild finden. Enthält die Tabelle keine Bildverweise, ersetzt „Diese Tabelle enthält keine Fotopfade.“ die Frage und der Import ist ohne Antwort möglich.

**„Ohne Import starten“** öffnet die leere Sammlung und verwirft die Auswahl. Wer schon eine Sicherung hat, kann sie dort unter „Einstellungen → Wiederherstellen“ öffnen. Eine vorhandene Sammlung startet direkt in der gewohnten Ansicht.

## Was mit den Fotos passiert

| Entscheidung | Fotoordner gewählt | Kein Fotoordner gewählt |
|---|---|---|
| Ja | Die App sucht die verlinkten Bilder im gewählten Ordner und merkt ihn sich. | Die App folgt den relativen Verweisen ausgehend von der ODS-Datei. |
| Nein oder keine Fotopfade | Die App merkt sich nur den Ordner. | Die App importiert nur die Stufen. |

Die vorliegende ODS enthält 55.671 Stufen und 37.067 Verweise, je Tabellenzeile ohne doppelte Ziele gezählt. Alle Ziele beginnen mit `../../Fotodatenbank/`. 37.047 verweisen auf JPG-Dateien, die übrigen 20 auf TIF oder CPT. Das sind Verweise, keine Aussage darüber, wie viele Dateien auf einem Gerät vorhanden sind.

**Beispiel für einen Umzug**

Die Tabelle verweist auf `../../Fotodatenbank/Quarz/A1.jpg`. Wird `D:\Fotos` gewählt, prüft die App `D:\Fotos\Quarz\A1.jpg`. Der Name des neuen Hauptordners ist frei wählbar. Unterordner bleiben erhalten. Bei gewähltem Ordner keine Suche außerhalb dieses Ordners und kein Ausweichen auf gleichnamige Dateien. Die App berücksichtigt JPG, JPEG, PNG und WebP. Webadressen öffnet sie nicht.

Bei „Ja“ zeigt die Seite vor dem einmaligen Import die Treffer an, etwa „98 von 100 Fotoverweisen gefunden. 2 Dateien fehlen.“ Bei keinem Treffer bietet sie „Ordner ändern …“ und die Wahl „Nein, nur Stufen importieren“ an. Ein Wechsel der Tabelle setzt die Antwort zurück. Ein Wechsel des Ordners erneuert die Prüfung. Fehlende Einzelbilder verhindern den Import der Stufen nicht.

Bei „Nein“ werden keine Bilddateien geprüft und keine Fotoverknüpfungen angelegt. Die ursprünglichen Zelltexte bleiben als Importdaten erhalten. Der gesonderte Befehl „Fotos zuordnen“ durchsucht später auf Wunsch den Ordner und nutzt auch Dateinamen und Stufennummern. Er läuft beim Einrichten nie automatisch.

## Abschluss und Fehler

- **Erfolg** öffnet die Sammlung mit einer Zusammenfassung. Bei „Ja“ nennt sie importierte Stufen, erstellte Verknüpfungen, fehlende Dateien und nicht unterstützte Formate getrennt. Bei „Nein“ genügt „55.671 Stufen importiert. Fotos wurden übersprungen.“ Die Werte kommen aus dem Import.
- **Ungültige Tabelle** zeigt den Grund direkt an der Auswahl, etwa „Die Spalten dieser Tabelle passen nicht zur Sammlung. Wähle eine ODS-Datei mit den Spalten A Code, Name, Paragenese …“. Bei einem abgebrochenen Dateidialog bleibt die letzte Auswahl erhalten.
- **Nicht erreichbarer Fotoordner** meldet „Der Fotoordner ist nicht erreichbar. Verbinde das Laufwerk oder ändere die Auswahl.“ Ohne Ordner bleibt der reine Tabellenimport möglich.
- **Fehler beim Import** belässt die Sammlung leer und die Auswahl für einen neuen Versuch auf der Seite. Falls lediglich das Speichern des Ordnerpfads nach erfolgreichem Import scheitert, die Sammlung öffnen und auf „Einstellungen → Fotos“ verweisen.
- **Abbruch vor dem Abschluss** lässt die Einrichtung beim nächsten Start wieder erscheinen. Nur ein erfolgreicher Import oder „Ohne Import starten“ schließt sie ab. Nach dem Überspringen ist dieselbe Seite über „Sammlung importieren“ und „Einstellungen → Daten“ erreichbar, solange die Sammlung leer ist.

## Umsetzung und Abnahme

1. In [main.tsx](../app/src/main.tsx) nach dem Laden der Metadaten über die Startansicht entscheiden. Den offenen Erststart beim Neuanlegen der Datenbank lokal pro Gerät markieren. Bestehende Installationen, auch mit leerer Sammlung, behalten ihre Startansicht. Die manuell geöffnete Seite erhält „Abbrechen“ statt „Ohne Import starten“.
2. In [lib.rs](../app/src-tauri/src/lib.rs) die nativen Auswahldialoge von Prüfung und Import trennen. Ausgewählte Pfade bis zur Bestätigung im Backend halten. Erst nach erfolgreichem Import den gewählten Ordner wie bisher in `Fotoordner.txt` hinterlegen. Die direkte Ordnerwahl in den Einstellungen bleibt unverändert.
3. In [import.rs](../app/src-tauri/src/import.rs) Tabellenprüfung und Pfadauflösung für Vorschau und Import gemeinsam nutzen. Echte Hyperlinks aus allen Spalten auswerten. Vor dem Schreiben die leere Sammlung erneut prüfen und die bestehende SQLite-Transaktion beibehalten. Während der Prüfung und des Imports den Fortschritt anzeigen und Mehrfachstarts verhindern.
4. In [Collection.tsx](../app/src/Collection.tsx) und [Specimen.tsx](../app/src/Specimen.tsx) bei unverknüpften Verweisen neutral formulieren, etwa „Zu dieser Stufe gibt es einen Fotoverweis aus der Tabelle.“ So erscheint das bewusste Überspringen nicht als Fehler.
5. Mit Testdaten die vier Kombinationen der Tabelle oben prüfen, außerdem fehlende und doppelte Verweise, umbenannte Ordner, Umlaute, ungültige Tabellen, Abbruch, Neustart und eine schon gefüllte Sammlung. Das Formular mit Tastatur, beiden Farbschemata und größter Schrift bei 820 × 580 px prüfen. Lange Pfade dürfen umbrechen, alle Aktionen bleiben durch Scrollen erreichbar.
