# Crystal journey – Änderungen

## 1.6.1 – 2. Januar 2027

Beim Update von 1.5.1 bleibt die Datenbankversion 10 unverändert.

### Excel, ODS und CSV direkt beim ersten Start importieren <!-- en: Import Excel, ODS and CSV files on first launch -->

- Wähle auf dem Willkommensbildschirm **Tabelle importieren**. Solange deine Sammlung leer ist, kannst du den Assistenten auch unter **Einstellungen → Daten & Sicherung** öffnen.
- Mit **Abbrechen** oder **Esc** kehrst du zum Willkommensbildschirm zurück. Die Einrichtung bleibt auch nach einem Neustart offen.

### Spalten zuordnen und Stufen in der Vorschau prüfen <!-- en: Map columns and preview specimens before importing -->

- Ordne die Spalten frei zu, fasse etwa Grube, Ort und Land zum Fundort zusammen und wähle Euro oder DM. Das bisherige 13-Spalten-Format erkennt die App automatisch. ([#23](https://github.com/RaffaelSchaefer/mineralDB/issues/23))
- In der Vorschau kannst du Zeilen mit fehlendem Mineral, doppelter Nummer oder unlesbarem Betrag einzeln prüfen. Auch ausgelassene Spalten bleiben an der Stufe unter **Originaldaten des Imports** erhalten.

## 1.6.0 – 2. Januar 2027

Beim Update von 1.5.1 bleibt die Datenbankversion 10 unverändert.

### Sammlungen aus Excel, ODS und CSV importieren <!-- en: Import collections from Excel, ODS and CSV -->

- Unter **Einstellungen → Daten & Sicherung → Tabelle importieren** übernimmst du eine Tabelle in die leere Sammlung. Ordne die Spalten frei zu, fasse etwa Grube, Ort und Land zum Fundort zusammen und wähle Euro oder DM. Das bisherige 13-Spalten-Format erkennt die App automatisch. ([#23](https://github.com/RaffaelSchaefer/mineralDB/issues/23))
- In der Vorschau siehst du direkt, wie deine Zuordnung die Stufe verändert. Bei fehlendem Mineral, doppelten Nummern und unlesbaren Beträgen kannst du die betroffenen Zeilen einzeln prüfen. Auch ausgelassene Spalten bleiben an der Stufe unter **Originaldaten des Imports** erhalten.

## 1.5.1 – 2. Januar 2027

### Fehlerbehebungen

- Unter Windows läuft der Etikettendruck jetzt in einem eigenen Prozess. Stürzt dieser ab, bleibt Crystal journey geöffnet. Prüfe vor einem erneuten Druck die Druckwarteschlange, damit du keinen Bogen doppelt bedruckst. Falls der Auftrag fehlt, kannst du über **PDF speichern** aus deinem PDF-Programm mit **100 %** drucken. ([#15](https://github.com/RaffaelSchaefer/mineralDB/issues/15))

## 1.5.0 – 2. Januar 2027

Beim Update von 1.4.0 bleibt die Datenbankversion 10 unverändert.

### Sammlung als HTML-Galerie exportieren <!-- en: Export your collection as an HTML gallery -->

- Mit **Auswahl als HTML** oder **Treffer als HTML** exportierst du Stufen in derselben Reihenfolge wie bei Excel. Wähle Felder, Fotos, Auflösung und Bildqualität. Die Vorschau zeigt dir, wie groß die Galerie mit eingebetteten Fotos oder mit einem separaten Bildordner wird.
- Die Galerie lässt sich offline öffnen oder auf deiner Webseite einbinden. Du kannst das Standarddesign verwenden, eigenes CSS einfügen oder reines HTML speichern. Crystal journey lädt nichts hoch.
- Private Angaben und eigene Felder sind anfangs abgewählt. Ausgeblendete Fotos bleiben ausgeschlossen. Die App erstellt Bildkopien ohne EXIF- und GPS-Daten und lässt deine Originale unverändert. Prüfe vor dem Teilen auch Freitexte und Bildinhalte.

### Stufenfotos auf Etiketten drucken <!-- en: Print specimen photos on labels -->

- Mit **Feld hinzufügen → Stufenfoto** setzt der Etikettendesigner für jede Stufe den ersten sichtbaren Fotofavoriten ein. Ohne Favoriten erscheint das erste sichtbare Foto. Wähle **Einpassen** für das ganze Bild oder **Ausfüllen** für einen randfüllenden Ausschnitt.
- Die Druckprüfung weist auf unlesbare Fotodateien hin. Im PDF sind die Fotos enthalten. Beim Weitergeben der Designvorlage als JSON bleiben die Stufenfotos und ihre Dateipfade privat.

### Mineralienklassen anzeigen <!-- en: Show mineral classes -->

- Unter **Kenndaten → Felder → Systematik** ergänzt **Mineralienklasse anzeigen** die Kennungen von Lapis, Strunz 9 und Dana 8 um die jeweiligen Klassennamen. Bei Quarz siehst du zum Beispiel „Oxide“ nach Strunz und „Gerüstsilikate“ nach Dana. Eigene Korrekturen werden berücksichtigt.

### Webgalerien mit KI-Assistenten erstellen <!-- en: Create web galleries with AI assistants -->

- Ein verbundener Assistent kann über MCP eine Galerie vorab prüfen. Zum Speichern braucht er **Lesen und vorschlagen** und einen separat freigegebenen Ordner. Dort kann er bis zum Widerruf ohne weitere Rückfrage neue Galerien anlegen. Private und eigene Felder sowie eigene Kenndatenänderungen bleiben beim MCP-Export ausgeschlossen.

## 1.4.0 – 29. Dezember 2026

**Datenbankversion 10** speichert eigene Kenndaten in der Sammlung. Beim ersten Öffnen einer älteren Sammlung erstellt die App im Datenordner eine Sicherung im bisherigen Format. Bewahre sie für einen möglichen Wechsel zurück auf.

### Kenndaten von Mineralien bearbeiten <!-- en: Edit mineral properties -->

- Über **Kenndaten → Werte ändern** kannst du Referenzwerte korrigieren oder fehlende Angaben ergänzen. Ein Stift am Feld öffnet deinen Wert zum Bearbeiten oder Zurücksetzen. Deine Angaben gelten auch für lokale Etiketten.

### Neuerungen vor dem Update ansehen <!-- en: Preview changes before updating -->

- Ein blauer Hinweis zeigt dir verfügbare Updates an. Bewege den Mauszeiger auf **Update** in der Seitenleiste oder gehe mit der Tabulatortaste dorthin. Die Vorschau zeigt neue Funktionen und die Zahl der behobenen Fehler. Wenn du den Hinweis schließt, kannst du ihn über **Update** wieder einblenden.

### Fehlerbehebungen

- Bei mehrdeutigen Namen wie „Fluorapophyllit“ bleiben die möglichen Arten getrennt. Die App übernimmt eigene Angaben erst nach deiner Bestätigung für eine später erkannte Art.

## 1.3.1 – 27. Dezember 2026

### Eigene Felder auf Etiketten

- Unter **Feld hinzufügen → Eigene Felder** findest du alle Felder deiner Sammlung, auch bei ausgeblendeter Spalte. Platziere und formatiere zum Beispiel Gewicht oder Erwerbsdatum und wähle, ob Feldname und Einheit erscheinen.
- Über **Mit Feld kombinieren** fasst du Länge, Breite und Höhe zu einer Zeile wie **24 × 16 × 12 mm** zusammen. Fehlende Angaben lässt die App samt Beschriftung und überflüssigen Trennzeichen weg. Eine eingetragene Null bleibt sichtbar.
- Vorschau, PDF und Druck übernehmen die Werte der jeweiligen Stufe. Wenn du ein Feld umbenennst, bleibt es im Design verknüpft. Beim Import eines Designs aus einer JSON-Datei ordnest du die Felder deiner Sammlung selbst zu. Die Werte deiner eigenen Felder werden dabei nicht mitgegeben.

Für das Update von 1.3.0 bleibt die Datenbankversion unverändert. Wenn du noch 1.2.0 oder älter nutzt, erstelle vor dem Update unter **Einstellungen → Daten & Sicherung → Jetzt sichern** eine Sicherung.

## 1.3.0 – 27. Dezember 2026

**Vor dem Update** empfehlen wir eine Sicherung unter **Einstellungen → Daten & Sicherung → Jetzt sichern**. Beim ersten Start stellt Crystal journey die Sammlung auf Datenbankversion 9 um. Für einen Wechsel zurück zu 1.2.0 brauchst du eine Sicherung aus der alten Version.

### Eigene Felder

- Unter **Einstellungen → Eigene Felder** kannst du Vorlagen für Maße, Gewicht, Beschreibung, Aufbewahrungsort und Erwerbsdatum auswählen oder eigene Felder anlegen. Zur Wahl stehen Text, mehrzeiliger Text, Datum und Zahl. Bei Zahlen kannst du eine Einheit wie mm oder g angeben.
- Ergänze die Angaben direkt an deinen Stufen. Auch nach einem ODS-Import kannst du sofort weiterarbeiten. Beim Umbenennen eines Feldes bleiben die Werte erhalten.
- Über **Spalten** blendest du die Felder in der Sammlung ein und kannst danach sortieren. Die Suche findet auch Angaben in ausgeblendeten Spalten. Mit dem Filter **Gewicht → Ohne Angabe** siehst du zum Beispiel, welche Stufen du noch wiegen musst.
- Der Excel-Export enthält alle eigenen Felder. Die SQLite-Sicherung bewahrt auch die Felder, ihre Werte und die Auswahl der sichtbaren Spalten.

### KI-Assistenten (Experiment)

- Ein Assistent kann Fundorte ohne Koordinaten finden und GPS-Positionen oder Mineralienatlas-Links vorschlagen. Du prüfst die Änderung einmal für alle Stufen am Fundort.
- Eigene Felder bleiben für Assistenten gesperrt, bis du **Eigene Felder einbeziehen** einschaltest. Dann kann der Assistent die Werte lesen, danach suchen und Änderungen vorschlagen.
- Offene Änderungen an bestehenden Stufen und Fundorten aus älteren Versionen musst du neu vorschlagen lassen. Nach einer Wiederherstellung schaltet die App den KI-Zugriff aus und legt offene Vorschläge bei der Sicherheitskopie ab.

## 1.2.0 – 26. Dezember 2026

### KI-Assistenten (Experiment)

- Ein KI-Assistent wie Claude kann deine Sammlung durchsuchen und Fragen dazu beantworten, etwa „Welche Fluorite aus dem Schwarzwald habe ich?“. Den Zugriff schaltest du unter **Einstellungen → Experimente → KI-Assistenten** ein. Er ist anfangs ausgeschaltet. Die [Anleitung](https://github.com/RaffaelSchaefer/mineralDB#ki-assistenten) beschreibt die Einrichtung für Claude Desktop, Claude Code und andere Programme mit MCP-Unterstützung.
- Mit **Lesen und vorschlagen** kann der Assistent neue Stufen und Änderungen vorschlagen. Sie erscheinen unter **KI-Vorschläge** mit dem bisherigen und dem neuen Wert. In die Sammlung kommt nur, was du übernimmst.
- Der Assistent kann Etikettendesigns entwerfen, als Vorschau zeigen und Druckaufträge vorbereiten. Du speicherst das Design und startest den Druck selbst.
- Was der Assistent abfragt, geht an seinen Anbieter. Erwerb und Wert erhält er erst mit **Erwerb und Wert einbeziehen**. Ausgeblendete Fotos, Dateipfade und der Papierkorb bleiben immer privat.

## 1.1.0 – 25. Dezember 2026

**Vor dem Update** empfiehlt sich eine Sicherung unter **Einstellungen → Daten & Sicherung → Jetzt sichern**. Beim ersten Start stellt Crystal journey die Sammlung auf Datenbankversion 7 um. Für einen Wechsel zurück zu 1.0.x brauchst du eine Sicherung aus der alten Version.

### Etiketten sammeln und gestalten

- Die Etikettenliste bleibt beim Schließen erhalten. Du kannst Stufen direkt beim Anlegen hinzufügen, die Liste durchsuchen und mehreren Stufen auf einmal eine Dosengröße zuweisen.
- Eigene Designs lassen sich in der Sammlung speichern, als Standard festlegen und als JSON weitergeben. Die App übernimmt bisher auf diesem Gerät gespeicherte Designs beim ersten Start.
- Für Logos und Hintergründe kannst du PNG, JPEG, WebP, GIF oder SVG verwenden und die Deckkraft getrennt regeln. Die Vorschau zeigt das Design auf unterschiedlichen Dosengrößen.
- QR-Codes enthalten wahlweise die Stufennummer, eine feste Webadresse oder einen eigenen Link je Stufe. Aus `https://example.org/{Nummer}` wird für die Stufe M-001 beispielsweise `https://example.org/M-001`.

### Drucken und sichern

- Unter Windows öffnet sich jetzt direkt der Druckdialog. Mit dem optionalen 50-mm-Kontrollstrich kannst du auf einem Probedruck prüfen, ob der Drucker die Maße einhält.
- Vor dem Druck und PDF-Export prüft die App alle Bögen. Hinweise zu kleinen Schriften, fehlenden Zeichen oder QR-Codes führen direkt zum betroffenen Etikett.
- SQLite-Sicherungen enthalten jetzt auch die Etikettenliste, Dosengrößen, Vorbesitz und eigene Designs mit eingebetteten Bildern. Papier- und Druckeinstellungen bleiben auf dem jeweiligen Gerät.

## 1.0.1 – 25. Dezember 2026

- Für Linux auf x86_64 steht ein AppImage mit signierten Updates zur Verfügung.

## 1.0.0 – 25. Dezember 2026

- Crystal journey unterstützt Deutsch und Englisch. Ein Rundgang hilft beim Einstieg.
- Mit dem Etiketteneditor kannst du Etiketten für deine Sammlung gestalten und drucken.
