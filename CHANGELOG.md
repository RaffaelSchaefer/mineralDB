# Crystal journey – Änderungen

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
