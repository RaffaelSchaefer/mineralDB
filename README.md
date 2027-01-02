# <img src="app/public/crystal-journey.svg" width="40" alt=""> Crystal journey

Crystal journey verwaltet deine Mineraliensammlung lokal auf deinem Rechner. Auf der [Projektseite](https://raffaelschaefer.github.io/mineralDB/) kannst du dir die App ansehen und [Crystal journey für Windows (x64), macOS (Apple Silicon) und Linux (x86_64) herunterladen](https://raffaelschaefer.github.io/mineralDB/#download). Die Dateien findest du auch unter [Releases](https://github.com/RaffaelSchaefer/mineralDB/releases/latest). Die App sucht beim Start nach einer neuen Version und spielt sie auf Knopfdruck ein. Die Programme enthalten weder die Sammlungsdatei noch Beispielbilder.

**Sprache / Language** – Beim ersten Start oder unter **Einstellungen → Allgemein → Darstellung → Sprache** wählst du Deutsch oder Englisch. Die Auswahl gilt sofort und bleibt auf diesem Gerät gespeichert. Deine Einträge und eigenen Etikettentexte bleiben unverändert.

[Explore the app and download Crystal journey in English](https://raffaelschaefer.github.io/mineralDB/en/). To switch to English, select **English** on the welcome screen or search for **Language** in **Einstellungen** (Settings). The setting also applies to the guided tour and Excel column headings.

[Was ist neu in Crystal journey?](CHANGELOG.md)

## Ausprobieren

Wähle beim ersten Start **Erste Stufe anlegen**, gib unter **Mineral** zum Beispiel „Fluorit“ ein und speichere die Stufe. Nur der Mineralname ist erforderlich. Nummer, Fundort und Fotos kannst du sofort oder später ergänzen. Direkt ausgewählte Fotos dürfen beliebige Dateinamen haben.

Mit **Rundgang starten** lernst du die App auf Wunsch zuerst kennen. **Überspringen** öffnet die leere Sammlung.

Auf Windows den Installer (`…-setup.exe`) ausführen. Er ist unsigniert, SmartScreen fragt deshalb nach („Weitere Informationen“, „Trotzdem ausführen“), und lädt WebView2 bei Bedarf nach. Auf dem Mac die App aus der DMG nach „Programme“ ziehen. Sie ist nur ad-hoc signiert und nicht notarisiert: Beim ersten Start blockiert macOS sie, freigeben geht unter Systemeinstellungen, Datenschutz & Sicherheit, „Trotzdem öffnen“. Die Version 0.1.0 (ZIP bzw. kopierte App) kann sich noch nicht selbst aktualisieren, sie wird einmal von Hand durch ein Release ersetzt. Die Sammlung bleibt dabei erhalten.

**Linux (x86_64)** – Speichere das AppImage in einem Ordner, in dem du Schreibrechte hast, damit die App sich aktualisieren kann. Erlaube in den Dateieigenschaften die Ausführung als Programm und öffne die Datei per Doppelklick. Die [Anleitung zum Start im Terminal](https://raffaelschaefer.github.io/mineralDB/#linux-start) enthält die Befehle für die aktuelle Version. Bei einer FUSE-Fehlermeldung hilft die [AppImage-Dokumentation](https://docs.appimage.org/user-guide/troubleshooting/fuse.html).

**Umstieg auf Crystal journey** – Die App öffnet die bisherige Sammlung automatisch. Unter Windows kann die alte Version installiert bleiben. Starte künftig **Crystal journey** über das Startmenü. Wenn du die alte Version deinstallierst, behalte die App-Daten, da beide Versionen dieselbe Sammlung verwenden. Auf dem Mac kann die aktualisierte App im Finder noch den alten Dateinamen tragen.

**Sammlung auf einen neuen Rechner übertragen.** Erstelle auf dem bisherigen Rechner unter **Einstellungen → Daten & Sicherung → Jetzt sichern** eine SQLite-Sicherung. Wähle auf dem Zielgerät beim ersten Start **Sammlung aus Sicherung öffnen** oder später **Einstellungen → Daten & Sicherung → Wiederherstellen**. Kopiere die Fotos separat.

**Excel, ODS oder CSV importieren.** Wähle beim ersten Start **Tabelle importieren**. Wenn du abbrichst, kehrst du zum Willkommensbildschirm zurück. Solange die Sammlung leer ist, kannst du den Assistenten auch unter **Einstellungen → Daten & Sicherung → Tabelle importieren** öffnen.

1. Wähle **Datei auswählen …** und öffne eine Excel-Arbeitsmappe (`.xlsx`), eine ODS- oder eine CSV-Datei. Wähle bei mehreren Tabellenblättern das passende Blatt und gib die Zeile mit den Überschriften an. Steht bei CSV alles in einer Spalte oder stimmen die Umlaute nicht, ändere **Spaltentrenner** oder **Zeichenkodierung** (UTF-8 oder Windows-1252).
2. Prüfe unter **Spalten zuordnen** die Vorschläge. In der **Stufenvorschau** siehst du sofort, wie die Angaben zusammenpassen. Mit den Pfeilen blätterst du durch die Zeilen. Nur **Mineral** ist Pflicht. Wähle für Grube, Ort und Land jeweils **Fundort** und lege die Reihenfolge und das Trennzeichen fest. Das Land erkennt die App am letzten Teil des Fundorts, wenn du die Angaben durch Kommas trennst. Leere Teile entfallen. Für **Wert** wählst du Euro oder DM für die ganze Spalte. Beträge wie `12,50` und `12.50` sind möglich.
3. Unter **Import prüfen** siehst du die ersten Stufen und wie viele Zeilen übernommen werden. Klappe einen Hinweis auf, um die ursprünglichen Zellwerte zu sehen. Über **Zuordnung ändern** kommst du direkt zur betroffenen Zeile. Doppelte Nummern bleiben erhalten. Unlesbare Beträge und Spalten mit der Auswahl **Nur Originaldaten** findest du an der Stufe unter **Originaldaten des Imports**. Ohne Mineral wird die Zeile ausgelassen. Im bisherigen 13-Spalten-Format ordnet die App die Spalten automatisch zu, wählt DM vor und übernimmt auch Stufen ohne Mineral.
4. Über **Zurück** kannst du die Zuordnung ändern. Die Schaltfläche zum Importieren nennt die genaue Zahl der Stufen. Erst mit diesem Klick speicherst du den geprüften Stand. Hast du die Datei zwischenzeitlich korrigiert, wähle sie erneut aus. Beim Abbrechen oder bei einem Schreibfehler bleibt die Sammlung unverändert.

**Fotos beim Import.** Ordne Spalten mit Bildpfaden dem Feld **Fotoverweis** zu. Das gilt auch für Excel- und ODS-Spalten, in denen ein Text auf ein Bild verlinkt. Mit **Nur Originaldaten** bleibt dort nur der sichtbare Text erhalten. Mit **Pfade aus der Tabelle verwenden** prüft sie relative und absolute lokale Pfade sowie `file:`-Links. Die Vorschau zeigt, wie viele Fotos erreichbar sind. Liegt der frühere Ordner `Fotodatenbank` jetzt woanders, wähle **Verschobenen Fotoordner verwenden** und gib seinen neuen Speicherort an. Die Unterordner müssen gleich geblieben sein. Bei Auswahl von `D:\Fotos` sucht die App etwa `../../Fotodatenbank/Quarz/A1.jpg` unter `D:\Fotos\Quarz\A1.jpg`. Mit **Fotoverweise überspringen** werden keine Bilder aus der Tabelle verknüpft. Der sichtbare Zelltext bleibt in den Originaldaten erhalten.

Der [Fotoindex](#fotoindex) ist unabhängig von den Verweisen in der Tabelle und zunächst ausgeschaltet. Beginnen deine Dateinamen mit der Stufennummer, etwa `M-2043 Fluorit.jpg` für die Stufe `M-2043`, kannst du **Fotos über Dateinamen zuordnen (optional)** aktivieren. Dann durchsucht die App nach dem Import den gewählten Ordner samt Unterordnern. Wenn die Zuordnung fehlschlägt, bleiben die Stufen erhalten. Unter **Einstellungen → Fotos** kannst du den Lauf erneut starten.

Es gibt keinen Abgleich zwischen Geräten. Bearbeite die Sammlung immer auf einem Hauptrechner. Sichere die Datenbank und die Fotodateien regelmäßig auf einem anderen Laufwerk. Sicherungen enthalten private Sammlungsdaten im Klartext.

## Bedienung

Bei leerer Sammlung erklärt der Rundgang, wie du Stufen anlegst, Fotos hinzufügst und deine Daten sicherst. Sobald du Stufen gespeichert hast, zeigt er dir auch die Suche, den Excel-Export, die Fundstellenkarte und den Etikettendruck. Ausgeschaltete Funktionen überspringt er. Mit **Esc** kannst du ihn beenden und über **Einstellungen → Allgemein → Rundgang starten** jederzeit wiederholen.

- **Sammlung und Fotos durchsuchen.** Strg+F bzw. ⌘F springt zur Suche. Sie durchsucht Nummer, Mineral, Paragenese, Fundort, Ausprägung und Erwerb (Art, Quelle, Jahr), auch nach Wortteilen. Bei `Silber Gold` müssen beide Wörter vorkommen. Für die Relevanz zählt die Reihenfolge der genannten Felder. Innerhalb eines Felds steht das ganze Wort vor dem Wortanfang und dem Wortteil. Auch die gespeicherten Werte deiner [eigenen Felder](#eigene-felder) sind durchsuchbar. Die App hebt die passenden Textstellen in der Trefferliste und in den Details hervor.
- **Ein- und ausschließen.** Gib `+ Silber + Gold - Quarz` ein und drücke Enter. So findest du Stufen mit Silber oder Gold, die keinen Treffer für Quarz enthalten. `- Grube Clara` schließt die ganze Wortgruppe aus. Bindestriche innerhalb einer Nummer bleiben erhalten. Für wörtliche Eingaben mit abgesetzten Vorzeichen verwende Anführungszeichen, etwa `"Hst-Ag-5 -1-1"`.
- **Filter hinzufügen.** Wähle neben einem Vorschlag **+ Einschließen** oder **− Ausschließen**. „Volltext enthält Silber“ findet auch „Quecksilber“. „Mineral ist Silber“ trifft nur den genauen Namen. Mehrere Plus-Werte im selben Feld sind Alternativen, verschiedene Felder gelten gemeinsam. Klicke auf das Vorzeichen zum Wechseln, auf den Wert zum Bearbeiten oder auf × zum Entfernen.
- **Paragenese und Ausprägung** stehen in der Tabelle und in den Details. Unter **Filter hinzufügen** kannst du für beide Felder einen Text eingeben, einen Vorschlag wählen oder nach „Ohne Angabe“ filtern. „Paragenese enthält Quarz“ findet zum Beispiel „Pyrit, Quarz“ und „Rauchquarz“. Die Ausprägung entspricht der Spalte „Ausbildung“ in der ODS- und der Excel-Datei.
- **Sortieren und exportieren.** Die Überschriften sortieren die Liste, ohne Suche zuerst nach Nummer in natürlicher Reihenfolge. „Nach Relevanz sortieren“ hinter dem „…“ der Kopfzeile führt zur Relevanz zurück. Erwerb und Wert liegen nicht offen, sondern in der Liste und in der Stufe hinter „…“. Das „…“ in der Kopfzeile sortiert danach. Wähle die gewünschten Stufen über die Kästchen aus und klicke auf **Auswahl als Excel**. Ohne Auswahl speichert **Treffer als Excel** alle Treffer in der aktuellen Reihenfolge. Die Excel-Datei (`.xlsx`) hat Filter und eine fixierte Kopfzeile und Nummernspalte. Über **Einstellungen → Daten & Sicherung** kannst du die gesamte Sammlung exportieren. Verwende für einen Umzug die SQLite-Sicherung.
- **Nach Fotos sortieren.** Klicke in der Kopfzeile auf das Fotosymbol, um Stufen mit sichtbaren Bildern zuerst zu sehen. Ein zweiter Klick zeigt die Stufen ohne Bild zuerst. Alle Treffer und Häkchen bleiben erhalten. Innerhalb beider Gruppen gilt die natürliche Nummernfolge. Ein alter Fotoverweis allein zählt als „Ohne Foto“.
- **Durch Treffer blättern.** In den Details führen → und ↓ zur nächsten Stufe, ← und ↑ zur vorherigen. Die Reihenfolge folgt der gefilterten und sortierten Tabelle oder Fotogalerie. Über die seitlichen Maustasten oder Alt+← und Alt+→ wechselst du zwischen besuchten Ansichten. Zurück führt aus den Details direkt zur Trefferliste.
- **Stufen löschen.** Öffne die Stufe, wähle **Löschen** und bestätige mit **In den Papierkorb**. Dort siehst du das Löschdatum und kannst die Stufe mit allen Originaldaten und Fotoverknüpfungen wiederherstellen. Nach drei Kalendermonaten entfernt die App sie endgültig. Sie prüft die Fristen beim Start, beim Öffnen des Papierkorbs, nach dem Einspielen einer Sicherung und im laufenden Betrieb stündlich. Die Fotodateien bleiben erhalten.
- **Neue Stufe** benötigt einen Mineralnamen. Ist die Nummer (A-Code) schon vergeben, steht die zugehörige Stufe direkt unter dem Feld. Mit „Trotzdem speichern“ kannst du die Nummer erneut verwenden. Beide Stufen bleiben getrennt. Beim Bearbeiten einer historischen Dublette darf die Nummer unverändert bleiben. Neue Werte sind in Euro, Altwerte in DM. Die zusätzliche Euro-Anzeige ist abschaltbar.
- **Vorschläge beim Anlegen und Bearbeiten** kommen aus deiner Sammlung. Für Mineral, Fundort, Paragenese und Quelle beginnt die Liste alphabetisch. Sobald weitere Angaben zu gespeicherten Stufen passen, stehen die häufigsten Werte aus den am besten passenden Stufen oben. Ein Klick auf „Meintest du …?“ übernimmt die Schreibweise. Bei mehreren Mineralen in der Paragenese ersetzt die App nur den letzten Eintrag nach Komma oder Semikolon. Mit Tab bleibt die eigene Eingabe stehen.
- **Hinweise im Formular** markieren ein Jahr in der Zukunft, ungewöhnlich hohe Werte und auffällige Maße in „Ausprägung“. Bei Angaben wie „51 mm × 22 mm“ oder „4 × 3 cm“ prüft die App jedes Maß. Sie weist auf Werte über 30 cm sowie auf null und negative Maße hin. Für den Wert der Stufe braucht die App mindestens 20 positive Vergleichswerte. Sie rechnet DM in Euro um und warnt oberhalb des Zehnfachen des 95. Perzentils. Du kannst die Stufe trotz dieser Hinweise speichern.
- **Fotos** zeigt alle Stufen mit sichtbaren Bildern. Wähle beim Anlegen einer Stufe **Fotos hinzufügen** oder öffne eine gespeicherte Stufe und wähle **Foto hinzufügen**. Du kannst JPEG-, PNG- und WebP-Dateien mit beliebigen Namen verknüpfen. Die App speichert den absoluten Pfad. Entfernst du eine Verknüpfung, bleibt die Datei erhalten. Ändert sich der Pfad, musst du das Foto neu verknüpfen. In der Tabelle steht das Fotosymbol für sichtbare Bilder und das Kettensymbol für einen Fotoverweis ohne sichtbares Bild. Für ganze Ordner gibt es den optionalen [Fotoindex](#fotoindex).
- **Foto auswählen und vergrößern.** Die kleinen Bilder unter der Vorschau wechseln das Foto. Wenn die Bildleiste den Fokus hat, geht das auch mit ← und →. Ein Klick auf das große Vorschaubild oder ein Bild in der Galerie öffnet die Großansicht. Dort blätterst du mit ← und → durch die Fotos der Stufe. Esc oder ein Klick auf den Hintergrund schließt die Ansicht. Zum Öffnen der Stufe klicke in der Galerie auf den Namen unter dem Bild oder in der Großansicht auf „Stufe öffnen“.
- **Dateipfad und Verknüpfung.** Unter der Vorschau stehen Dateiname und Bildnummer. Über „…“ neben dem Augensymbol siehst du den ganzen Pfad und kannst die Verknüpfung nach Bestätigung entfernen.
- **Favoriten.** Mit dem Stern markierst du ein Foto als Favorit. Favoriten stehen in der Stufe vorn. Die Galerie zeigt Stufen mit Favoriten zuerst und verwendet jeweils den ersten sichtbaren Favoriten als Vorschaubild.
- **Fotos ausblenden.** Über das Augensymbol blendest du ein Foto aus. Die Fotosortierung und der Excel-Export berücksichtigen nur sichtbare Bilder. Unter **Einstellungen → Fotos → Ausgeblendete Fotos anzeigen** kannst du alle Bilder auf diesem Gerät anzeigen und einzelne über „Einblenden“ wieder dauerhaft sichtbar machen. Die Sicherung enthält alle Verknüpfungen samt Markierungen. Die Originaldateien bleiben unverändert.
- **Stufen am Fundort oder im Land anzeigen.** In den Details und auf der Karte öffnet „Stufen anzeigen“ die Sammlung am gewählten Fundort. Hat das Land weitere Stufen, kannst du sie über den Pfeil daneben aufrufen. Unter **Fundstellenkarte → Länder** siehst du die Zahl der Fundorte und Stufen je Land. Suche ein Land und klicke auf die Zeile, um alle zugehörigen Stufen in der Sammlung zu sehen.
- **Fundstellenkarte** zeigt die Zahl der Stufen pro Punkt. Blaue Kreise stehen für die ungefähre Lage von Fundgebieten, grüne für gespeicherte Fundorte. Bei wenig Platz zeigt ein Kreis die Summe mehrerer Punkte. Ein Klick zoomt hinein und öffnet die zugehörigen Fundorte rechts.
- In den **Einstellungen** durchsucht **Strg+F** oder **⌘F** alle Bereiche. Gib zum Beispiel „Etiketten“, „Schriftgröße“ oder „Backup“ ein. Du kannst Einstellungen direkt im Suchergebnis ändern. Mit **Esc** im Suchfeld kehrst du zum vorherigen Bereich zurück.
- **Updates.** Ist eine neue Version verfügbar, erscheint direkt über **Einstellungen** der Eintrag **Update**. Bewege den Mauszeiger darauf oder wähle ihn mit der Tabulatortaste aus, um die Neuerungen und die Zahl der behobenen Fehler zu sehen. Mit **Esc** schließt du die Vorschau. Ein Klick auf **Update** bringt dich zum blauen Hinweis, auch wenn du ihn schon geschlossen hast. Erst **Jetzt aktualisieren** startet die Installation.
- Unten in der Seitenleiste findest du **Fehler melden** und **Funktionswunsch**. Beide öffnen den passenden GitHub-Entwurf im Standardbrowser. Bei Fehlern trägt die App ihre Version ein. Deine Sammlung bleibt lokal. Prüfe Text und Bilder vor dem Absenden auf private Angaben, denn das GitHub-Issue ist öffentlich.
- Unter **Einstellungen → Funktionen** kannst du Fotogalerie, Fundstellenkarte, Etiketten sowie die Schaltflächen für Excel und [HTML](#webgalerie-als-html) in der Sammlung einzeln ein- und ausschalten. Alle sind anfangs aktiv. Deine Daten und Designs bleiben erhalten. Die vollständige Excel-Ausgabe unter **Einstellungen → Daten & Sicherung** bleibt verfügbar.
- Unter **Einstellungen → Allgemein** änderst du Farbschema, Schriftgröße und Währungsanzeige. Unter **Daten & Sicherung** kannst du deine Sammlung sichern und wiederherstellen. Die Wiederherstellung überprüft die gewählte Sicherung und legt vorher eine Sicherheitskopie neben der aktiven Datenbank an. Die Einstellung der Anzeige bleibt pro Gerät lokal. Strg bzw. ⌘ und Plus oder Minus ändern die Schriftgröße.

## Webgalerie als HTML

1. Suche und sortiere in **Sammlung** wie für Excel. **Auswahl als HTML** übernimmt die markierten Stufen in Listenreihenfolge. Ohne Häkchen exportiert **Treffer als HTML** alle Treffer, ohne Filter die ganze Sammlung. **Zurück** und **Abbrechen** lassen die Häkchen stehen.
2. Gib Titel und Beschreibung ein und wähle die öffentlichen Felder. Erwerbsdaten, Wert, Vorbesitz, genaue Koordinaten und eigene Felder sind bei jedem Start abgewählt. Gewählte Kenndaten berücksichtigen deine Änderungen am Mineral. Die Bearbeitungsnotiz bleibt privat.
3. Wähle das erste Favoritenfoto je Stufe, alle Favoriten, alle sichtbaren Fotos oder keine Fotos. Bei der ersten Option verwendet die App das erste sichtbare Foto, wenn du keinen Favoriten markiert hast. Ausgeblendete Fotos bleiben auch bei eingeschalteter Anzeige ausgeschlossen.
4. Wähle unter **Gestaltung und Bildformat** das Design, bei Fotos auch die längste Bildseite, JPEG-Qualität und Einbindung. Kleine Bilder werden nicht vergrößert. Die App erzeugt neue JPEGs ohne EXIF- oder GPS-Daten und lässt die Originale unverändert. Transparente Bereiche erhalten einen weißen Hintergrund.
5. Vergleiche beide Größen in der Vorschau und blättere durch die Stufen. Prüfe private Angaben, Freitexte, sichtbare Bildinhalte und Hinweise zu fehlenden Fotos. Zeilen mit erkannten Dateipfaden entfallen. Unlesbare Bilder und Bilder über 128 MiB Dateigröße, 16.384 Pixel je Seite oder 256 MiB dekodierter Bilddaten werden übersprungen.
6. Wähle bei **Speichern …** einen neuen Dateinamen. Vorhandene Dateien bleiben erhalten. Öffne die HTML-Datei zum Prüfen direkt im Browser. Alle drei Varianten funktionieren offline.

- **Fluent 2 (Standard)** passt sich an Bildschirm und Farbschema an. Auf breiten Bildschirmen kannst du bei mehreren Stufen zwischen **Ausstellung** und **Raster** wechseln. Auf dem Smartphone stehen Foto und Beschriftung untereinander. Öffne ein Foto per Klick oder mit **Tab** und **Enter**. Scrolle für weitere Aufnahmen derselben Stufe. Mit **Esc** kehrst du an die gleiche Stelle zurück. Ältere Browser ohne Popover-Unterstützung zeigen die Fotos untereinander.
- **Eigenes CSS** ersetzt das Standarddesign. Bearbeite das Beispiel oder füge CSS ohne `<style>`-Tags ein. Jede Stufe ist ein `article` mit Überschrift `h2`, optionalem Fundort `.place`, Angaben in `dl` und Fotos in `figure`. Mit `img { max-width: 100%; height: auto; }` passen die Fotos auch auf schmale Bildschirme. Importe, Bildverweise wie `url()` und erkannte Dateipfade sind gesperrt. Dein CSS steht einschließlich Kommentaren in der HTML-Datei. Beim Zurückgehen bleibt der Entwurf erhalten, beim Schließen des Assistenten wird er verworfen.
- **Nur HTML (ohne CSS)** zeigt die Angaben jeder Stufe in einer zweispaltigen Tabelle. Links stehen die Feldnamen, rechts die Werte. Die Datei enthält weder Stylesheets noch Inline-Stile. Der Browser zeigt alle gewählten Fotos direkt in der exportierten Größe. Große Bilder können breiter als der Bildschirm sein.

**Eine HTML-Datei** enthält die Fotos als Base64. Zum Weitergeben reicht die Datei. **HTML mit Bildordner** verlinkt die JPEG-Kopien relativ. Kopiere den neu angelegten Ordner `images-…` unverändert neben die HTML-Datei. Diese Variante eignet sich besonders für viele Bilder.

Die App lädt nichts hoch. Für eine eigene Website kannst du die Dateien später selbst auf deinen Webspace kopieren und die Galerie etwa mit `<a href="Mineralien.html">Mein Mineralienkabinett</a>` verlinken. Passe den Dateinamen an. Die Galerie braucht weder Crystal journey noch eine Datenbank.

**English** · In **Collection**, use **Selection to HTML** for checked specimens or **Results to HTML** for all current matches in list order. Choose public fields and photos, then check the preview, privacy warnings and file sizes. **Single HTML file** embeds the photos. If you choose **HTML with image folder**, keep the new `images-…` folder next to the file when moving or uploading it. Open the HTML file directly in a browser to check it offline. Nothing is uploaded automatically.

Choose a **Gallery style** in step 3, even when exporting without photos.

- **Fluent 2 (default)** adapts to screen size and color scheme. Switch between **Exhibition** and **Grid** on wide screens. On phones the label follows the photo. Click a photo or press **Enter** to enlarge it, scroll for more views and press **Esc** to return. Older browsers without popover support show all photos inline.
- **Custom CSS** replaces Fluent 2. Edit the example or paste CSS without `<style>` tags. Target `article`, `h2`, `.place`, `dl` and `figure img`. Imports, image references such as `url()` and detected file paths are blocked. The HTML file includes your CSS and its comments. Going back keeps the draft until you close the wizard.
- **Plain HTML (no CSS)** shows each specimen’s details in a two-column table with field names on the left and values on the right. The file contains no stylesheets or inline styles. All selected photos appear at their exported size and may be wider than the screen.

## Eigene Felder

Ab Version 1.3.0 kannst du Maße, Gewicht und eine Beschreibung direkt an bereits importierten Stufen ergänzen. Ein erneuter Import ist dafür nicht nötig. **Ausprägung** und die Originaldaten bleiben erhalten. Den Verkäufer kannst du weiterhin unter **Erwerb → Kauf → Quelle** eintragen.

1. Öffne **Einstellungen → Eigene Felder**. Wähle die gewünschten Vorlagen einzeln aus. Zur Wahl stehen **Länge**, **Breite** und **Höhe** in mm, **Gewicht** in g, **Beschreibung** für mehrere Zeilen, **Aufbewahrungsort** und **Erwerbsdatum**. Über **Feld anlegen** kannst du einen eigenen Namen vergeben und **Zahl**, **Text**, **Mehrzeiliger Text** oder **Datum** wählen. Nur bei Zahlen kannst du eine Einheit ergänzen.
2. Öffne in der **Sammlung** eine Stufe und wähle **Bearbeiten** oder lege eine **Neue Stufe** an. Trage unter **Eigene Felder** zum Beispiel `42,5` bei Länge ein. Gib die Zahl ohne Einheit und ohne Tausendertrennzeichen ein. Dezimalkomma und Dezimalpunkt funktionieren beide. `0` bleibt ein Messwert. Um eine Angabe zu entfernen, leere das Feld und speichere die Stufe. Die Details zeigen die ausgefüllten Felder mit ihren Einheiten.
3. Über **Sammlung → Spalten** wählst du aus, welche eigenen Felder in der Liste erscheinen. Bestätige mit **Übernehmen**. Mit einem Klick auf die Spaltenüberschrift sortierst du die Stufen. Die Auswahl gilt für diese Sammlung. Die Suche findet auch Werte in ausgeblendeten Spalten.
4. Über **Filter hinzufügen** kannst du gezielt in einem Feld suchen. Textfelder finden auch Teile eines Worts, Zahlen und Daten den genauen Wert. Mit **Gewicht** und **Ohne Angabe** findest du alle Stufen, die du noch wiegen möchtest. Du kannst Treffer ein- oder ausschließen.
5. Beim **Excel-Export** von Auswahl, Treffern oder gesamter Sammlung erhält jedes eigene Feld eine Spalte, auch wenn sie in der Liste ausgeblendet ist. Die Einheit steht im Spaltentitel. Du kannst mit den Zahlen und Datumswerten in Excel weiterrechnen. Daten vor 1900 bleiben als Text erhalten.

**Ändern und löschen.** Unter **Einstellungen → Eigene Felder → Bearbeiten** kannst du ein Feld umbenennen. Alle Werte bleiben der jeweiligen Stufe zugeordnet, auch wenn du deren Nummer änderst. Den Feldtyp kannst du nur bei leerem Feld wechseln. Eine geänderte Einheit gilt nach Bestätigung für alle eingetragenen Zahlen. Die App rechnet sie dabei nicht um.

Eine Stufe behält ihre Angaben im Papierkorb, bis du sie endgültig löschst. **Feld und Werte löschen** entfernt dagegen das Feld samt Werten sofort aus der ganzen Sammlung, einschließlich der Stufen im Papierkorb. Prüfe vor dem Bestätigen, wie viele Stufen betroffen sind. Wenn du das Feld nur aus der Liste ausblenden möchtest, entferne das Häkchen unter **Spalten**.

## Etiketten für Sammlungsdosen

### Stufen sammeln und Dosengrößen zuweisen

1. Markiere in der **Sammlung** die gewünschten Stufen oder grenze die Treffer ein. **Zur Etikettenliste** hängt die Auswahl in Listenreihenfolge an. Ohne Markierung werden nur eingegrenzte Treffer hinzugefügt. Wenn alle Stufen zu sehen sind, öffnet **Etiketten** die bestehende Liste. Eine Stufe kommt höchstens einmal darin vor.
2. Auch in der Detailansicht kannst du eine Stufe hinzufügen. Beim Anlegen einer Stufe findest du unter **Etikett** die Option **Beim Speichern zur Etikettenliste hinzufügen**. Dort kannst du auch die Dosengröße und den Vorbesitz eintragen. Der Vorbesitz wird ausschließlich aus deinen Angaben übernommen.
3. Direkt unter **Etiketten** kannst du mit **Stufen auswählen** oder **Hinzufügen** die Sammlung durchsuchen. Häkchen bleiben auch über mehrere Suchanfragen hinweg gesetzt. Bereits aufgenommene Stufen erkennst du an **Im Auftrag**. Über **In Sammlung filtern** erreichst du die weiteren Filter.
4. Bei einer vorhandenen Liste öffnet **Etiketten** direkt den **Druckauftrag**. Suche dort nach Mineral oder Nummer. Mit der Eingabetaste springst du zum ersten Treffer. Die Suche und die Markierungen helfen beim Bearbeiten. Gedruckt wird der ganze Auftrag. Entferne einzelne Stufen mit dem Kreuz oder mehrere markierte Stufen mit dem Papierkorbsymbol. Die Sammlung bleibt dabei erhalten. Löschst du dagegen eine Stufe aus der Sammlung, verschwindet sie auch aus dem Auftrag.
5. Klicke neben einer Stufe auf ihre Maße oder markiere mehrere Stufen und wähle **Größe**. Mit Fokus auf einer Markierung oder Stufe wählst du mit **1**, **2** und **3** die Formate **25 × 25**, **40 × 30** und **55 × 37 mm**. Ohne Markierung gilt die Taste für die fokussierte Stufe. Eigene Maße kannst du unter **Standardgröße** als Dosenformat speichern.
6. Individuell zugewiesene Größen bleiben an der Stufe gespeichert, auch wenn sie gerade der Standardgröße entsprechen. Zurücksetzen löscht die Zuordnung. Anschließend gilt die Standardgröße des jeweiligen Druckauftrags. Unter **…** in der Kopfzeile der Liste kannst du alle Größen zurücksetzen oder die Liste leeren.

### Designs anlegen und verwalten

Öffne **Etiketten → Designs** in der Seitenleiste. **Neues Design** startet mit einer leeren Fläche. Alternativ kannst du eine der vier Vorlagen anpassen. Die Vorschauen verwenden die aktuelle Stufe deines Auftrags oder eine Beispielstufe. Mit **Verwenden** übernimmst du ein Design für den Auftrag.

- **Sammlungsdose** setzt Mineral, Paragenese, Fundort und Nummer in einen Doppelrahmen. Wenn das Feld **Vorbesitz** sichtbar und sein Text leer ist, verwendet es den Eintrag der jeweiligen Stufe. Ein fester Text im Design gilt für alle Stufen. Kontrolliere ihn und die Fußzeile im Druckauftrag.
- **Systematik** kann Formel, Kristallsystem, Strunz 9 und Lapis anzeigen. Deine eigenen Kenndaten haben in der lokalen Vorschau, im PDF und beim Druck Vorrang. Unter **Freitext** fügt das Plus Platzhalter wie `Nr. {Nummer}` ein. Deutsche und englische Platzhalter funktionieren unabhängig von der Sprache der App.
- Ab Version 1.3.1 findest du unter **Feld hinzufügen → Eigene Felder** alle Felder deiner Sammlung, auch ausgeblendete Spalten. Lege neue Felder unter **Einstellungen → Eigene Felder** an. Wähle zum Beispiel **Gewicht** und schalte **Feldname anzeigen** oder **Einheit anzeigen** nach Bedarf ein. Bei fehlenden Angaben entfallen auch Name und Einheit. Eine eingetragene Null bleibt sichtbar.
- Für **Maße in einem Textfeld** wähle **Länge** und ergänze rechts über **Mit Feld kombinieren** zuerst **Breite**, dann **Höhe**. Mit dem Trennzeichen **×** und ausgeschalteten Feldnamen erscheint die gemeinsame Einheit einmal am Ende, etwa `38 × 24 × 16 mm`. Fehlt die Breite, ergibt sich `38 × 16 mm`. Schalte die Feldnamen ein, wenn erkennbar sein soll, welche Maße vorliegen.
- **QR-Code** enthält standardmäßig die Stufennummer. Unter **Link** gibst du eine Webadresse mit `https://` oder `http://` ein. Für einen eigenen Link je Stufe setzt du mit **Nummer einfügen** den Platzhalter in die Adresse, etwa `https://beispiel.de/stufen/{Nummer}`. **Beim Scannen** zeigt die fertige Adresse einschließlich kodierter Sonderzeichen. Ohne Platzhalter ist der Link für alle Stufen gleich. Die App ruft ihn nicht auf.
- **Feld hinzufügen → Stufenfoto** zeigt auf jedem Etikett den ersten sichtbaren Fotofavoriten der jeweiligen Stufe. Gibt es keinen sichtbaren Favoriten, erscheint das erste sichtbare Foto. Ausgeblendete Fotos bleiben ausgeschlossen, auch wenn du sie in der Galerie zur Verwaltung einblendest. Ohne sichtbares Foto bleibt das Feld leer. Ist die gewählte Datei nicht lesbar, nennt die **Druckprüfung** die betroffene Stufe. Du kannst die Datei wieder zugänglich machen oder mit leerem Bildfeld fortfahren, sofern das Etikett noch Inhalt hat.
- **Logo oder Bild** fügt auf allen Etiketten dasselbe Bild oder das eingebaute Kristallsymbol ein. Unter **Hintergrund & Rahmen** lädst du unabhängig davon ein Hintergrundbild. Für Stufenfoto und Hintergrund zeigt **Einpassen** das ganze Bild. **Ausfüllen** beschneidet bei Bedarf die Ränder. Beide Varianten erhalten das Seitenverhältnis.
- Für Logo und Hintergrund kannst du die **Deckkraft** unabhängig von 0 bis 100 % regeln. Transparente Bereiche bleiben erhalten. Die App bettet PNG, JPEG, WebP, GIF und SVG lokal als Standbild ein. Für Rasterbilder gelten höchstens 15 MB und 50 Megapixel, für eigenständige SVG-Dateien 1 MB.
- Wähle ein Feld auf dem Etikett oder in der Feldliste. Die Eigenschaften zeigen die passenden Einstellungen für Schrift, Farbe, Position und Größe. Bei schmalem Fenster wechselst du zwischen **Felder** und **Eigenschaften**. Mit **Vorschau** siehst du das Druckbild ohne Hilfslinien oder Griffe.
- Ziehe ein Feld an die gewünschte Stelle und ändere seine Größe an einer der vier Ecken. Position und Größe kannst du auch in Millimetern eingeben. Pfeiltasten verschieben um 0,1 mm, mit **Umschalt** um 1 mm. **Alt** setzt beim Ziehen das Einrasten aus. **Esc** hebt die Feldauswahl auf, **Entf** blendet das Feld aus. **Strg/⌘ + Z** macht Änderungen rückgängig, **Strg/⌘ + Y** oder **Strg/⌘ + Umschalt + Z** stellt sie wieder her. **Strg/⌘ + S** speichert das Design.
- Über **Vergleichen** prüfst du alle drei Standardformate nebeneinander. Die Schrift passt sich dem verfügbaren Platz an. Für schmale Felder steht DejaVu Sans Condensed zur Wahl.
- **Design speichern** legt das Design in der Sammlung ab. Der Stern bestimmt den Standard. Unter **…** kannst du eigene Designs umbenennen, duplizieren, löschen oder als JSON exportieren. **Importieren** behält gleichnamige Designs und vergibt für die Kopie einen neuen Namen. Prüfe Texte, Links und eingebettete Bilder, bevor du ein Design weitergibst.
- Das Design und die JSON-Datei enthalten für das **Stufenfoto** nur die Feldeinstellungen. Fotos und lokale Fotopfade werden nicht mitgegeben. Feste Logos und Hintergrundbilder bleiben eingebettet. Das dynamische Feld steht nur im lokalen Designer zur Verfügung.
- Vorschau, PDF und Druck verwenden lokale JPEG-Kopien der Stufenfotos ohne Originalmetadaten und mit höchstens 1.200 Pixeln an der längeren Bildkante. Transparente Bereiche erscheinen weiß. Die Originaldateien bleiben unverändert. Beim Weitergeben eines **PDF** sind die verwendeten Fotos enthalten.
- Das Design speichert Verweise auf eigene Felder. Die Werte kommen beim Drucken aus der jeweiligen Stufe. Beim Umbenennen und in einer vollständigen Sammlungssicherung bleiben die Verweise erhalten. Nach einem **JSON-Import** oder wenn ein Feld gelöscht wurde, öffne **Bearbeiten → Feld zuordnen** und wähle das passende Feld der Sammlung. Bis dahin bleibt diese Angabe leer.

### Druckauftrag prüfen und ausgeben

1. **Gerade Schnitte** ordnet die Etiketten in Reihen an. **Papier sparen** probiert zusätzlich gedrehte Etiketten aus. Ein Klick in die automatische Bogenvorschau wählt eine Stufe aus. Ein Doppelklick oder **Etikett** zeigt sie vergrößert. Die kleine Blattübersicht markiert, wo sie gedruckt wird. Bei schmalem Fenster wechselst du zwischen **Stufen** und **Einstellungen**.
2. Unter **Blatt & Druck** stellst du Papierformat (DIN A3 bis A6 oder eigene Maße), Ränder, Abstände, Kopien und Schnittmarken ein. Der Abstand beträgt anfangs 3 mm. Bei 0 mm genügt ein gemeinsamer Schnitt. Die letzten gültigen Einstellungen, benannte Blattprofile und eigene Standardgrößen bleiben auf diesem Gerät gespeichert.
3. Für **Vorgestanzter Bogen** verwendest du ein einheitliches Raster. Bei abweichenden Dosengrößen lässt sich das Rastermaß nur für diesen Bogen anwenden. Klicke auf Blatt 1 den ersten freien Platz an. Bei einem Neustart beginnt die App wieder mit Platz 1.
4. Unter dem Bogen siehst du Hinweise zum aktuellen Blatt. **Prüfen** untersucht den gesamten Auftrag. Klicke auf einen Hinweis, um das betroffene Etikett zu öffnen. Über den Mineralnamen unter dem Etikett kannst du die Stufendaten korrigieren. Kleine Schrift, fehlende Zeichen und kleine oder fehlende QR-Codes lösen Hinweise aus. Leere Etiketten musst du vor der Ausgabe korrigieren. **PDF speichern** und **Drucken …** führen diese Prüfung automatisch durch.
5. Auf macOS und Windows öffnet **Drucken …** den Systemdialog. Unter Linux oder wenn der Windows-Druckdialog nicht verfügbar ist, öffnet sich das PDF-Programm. Wähle das passende Papierformat und **Tatsächliche Größe** oder **100 %**. Für einen Probedruck auf Normalpapier kannst du den **50-mm-Kontrollstrich** einschalten. Miss die Strecke zwischen den beiden äußeren Querstrichen nach. Dafür muss ein ausreichend langer Blattrand mindestens 9 mm breit sein.

Falls der Windows-Druck abbricht, prüfe zuerst die Druckwarteschlange und die bereits gedruckten Bögen. Fehlende Etiketten kannst du über **PDF speichern** aus deinem PDF-Programm in **Tatsächlicher Größe (100 %)** drucken.

## Kenndaten und Mineralienatlas

Unter **Einstellungen → Funktionen → Nachschlagen** schaltest du die einzelnen Funktionen unabhängig voneinander ein oder aus. Die Auswahl gilt für dieses Gerät.

- **Kenndaten anzeigen** ist anfangs eingeschaltet. In einer Stufe öffnest du **Kenndaten → Felder**. Wähle die gewünschten Angaben und bestätige mit **Übernehmen**. Diese Auswahl gilt für alle Stufen auf diesem Gerät. Sie ändert keine Sammlungsdaten. Über die Einstellungssuche gelangst du mit „Lapis“ oder „Kristallsystem“ zu **Felder wählen**, auch wenn gerade keine Stufe geöffnet ist.
- **Standard** stellt die Grundansicht mit Formel, Kristallsystem, Mohs-Härte, Lapis-Systematik, Strunz 9, Dana 8 und Zusammensetzung wieder her. Du kannst unter anderem Dichte, Farbe, Glanz, IMA-Status und Gitterparameter ergänzen. **Lapis-Gruppe** kennzeichnet eine Gruppenangabe ohne bekannte laufende Mineralnummer.
- Unter **Kenndaten → Felder → Systematik** ergänzt **Mineralienklasse anzeigen** jede eingeblendete Kennung um die passende Klasse. Bei Quarz siehst du unter Strunz 9 „4.DA.05 – Oxide“ und unter Dana 8 „75.01.03.01 – Gerüstsilikate“. Die App berücksichtigt auch Lapis-Gruppen und eigene Korrekturen. Nach dem Wiederherstellen gilt die Katalogkennung. Bei mehrdeutigen Angaben bleibt die Kennung allein stehen. Die Option ist anfangs ausgeschaltet und gilt nur auf diesem Gerät. Die **Kristallklasse** bleibt ein eigenes Feld.
- Unter **Kenndaten → Werte ändern** kannst du Formel, Kristallsystem, Mohs-Härte, Dichte, Lapis, Strunz 9 und Dana 8 ergänzen oder korrigieren. Optional kannst du eine Quelle oder Anmerkung eintragen. Du siehst vor dem Speichern, für wie viele Stufen die Änderung gilt. Bei einer eindeutig erkannten Art teilen sich deutsche und englische Namen sowie Synonyme die Werte, etwa Titanit und Sphen. Für die Messung an einer einzelnen Stufe kannst du ein **eigenes Feld** verwenden.
- Bei einem unbekannten oder mehrdeutigen Namen gelten deine Angaben nur für diese Bezeichnung. Angaben für „Fluorapophyllit“ ändern daher keine Werte für „Fluorapophyllit-(K)“. Findet ein späteres Update eine eindeutige Art, kannst du die Zuordnung unter **Werte ändern** bestätigen. Bereits vorhandene eigene Werte der Art bleiben geschützt.
- Ein **Stift** neben dem Feld öffnet deinen Wert direkt. Über **Wiederherstellen** gilt wieder der aktuelle Katalogwert. Das **Infosymbol** zeigt die Quellen und deine Anmerkung. Unter **Einstellungen → Funktionen → Nachschlagen → Eigene Änderungen** findest du auch Einträge, zu denen es inzwischen keine Stufe mehr gibt.
- Unter **Zusammensetzung** kannst du zwischen Massen- und Atomanteilen wechseln. Die App verwendet deine eigene Formel, falls du eine hinterlegt hast. Die Berechnung funktioniert auch bei ausgeblendetem Formelfeld und entfällt bei uneindeutiger Zusammensetzung. Einige Beschreibungen bleiben in der englischen Ansicht im deutschen Original.
- Die App speichert nur deine Änderungen und die zugehörige Anmerkung in der Sammlung. Alle anderen Werte folgen dem mitgelieferten Offline-Verzeichnis. Eigene Kenndaten und Anmerkungen bleiben bei KI-Abfragen, KI-Etikettenvorschauen und im Excel-Export privat.
- **Links zum Mineralienatlas anzeigen** ist anfangs ausgeschaltet. Bei einem einzelnen Mineralnamen öffnet **Mineralienatlas ↗** neben **Beschreibung** den entsprechenden Eintrag im Standardbrowser. Bei seltenen Schreibweisen kann der Atlas den Namen eventuell nicht zuordnen.

Für einen Fundort wählst du in den Stufendetails oder auf der Fundstellenkarte **Atlas-Link hinzufügen**. Über **Mineralienatlas öffnen** gelangst du ohne Übermittlung des Fundortnamens zur Startseite. Suche dort die richtige Fundstelle, kopiere die HTTPS-Adresse aus dem Lexikon oder den Kurzlink wie `https://www.mineralienatlas.de/?l=40242` und füge ihn in den Dialog ein. Nach dem Speichern ist der Link für alle Stufen dieses Fundorts verfügbar. Über das Symbol daneben kannst du ihn ändern oder entfernen. Die Koordinaten bleiben erhalten.

Erst ein Klick auf einen externen Link öffnet die Seite im Browser. Dabei wird der Mineralname oder die gespeicherte Adresse verwendet. Die App lädt keine Atlas-Inhalte im Hintergrund. Das Ausschalten blendet die Links aus und behält gespeicherte Adressen für später.

## Fundorte verorten

Bei fehlenden Koordinaten erkennt die App Fundgebiete, Bundesstaaten, Provinzen und Länder anhand des Fundorttexts und der Länderangabe. So erhalten 54.154 der 55.671 Stufen aus der ODS-Tabelle eine ungefähre Position in 224 Gebieten in 109 Ländern. Die blauen Gebietsmarkierungen bleiben eine Anzeigehilfe. Gespeicherte Koordinaten haben Vorrang.

Die Positionen für [Länder](https://www.naturalearthdata.com/downloads/10m-cultural-vectors/10m-admin-0-countries/) und ausgewählte [Verwaltungsgebiete](https://www.naturalearthdata.com/downloads/10m-cultural-vectors/10m-admin-1-states-provinces/) stammen aus Natural Earth 1:10m, Version 5.1.1. Die benötigten Daten sind in der App enthalten.

### Fundorte automatisch erkennen

Auf der **Fundstellenkarte** startet **Fundorte automatisch erkennen** einen lokalen Abgleich aller Fundorte ohne gespeicherte Position. Unter **Einstellungen → Funktionen → Nachschlagen** kannst du die Funktion ausblenden. Sie ist anfangs verfügbar und startet erst auf Klick.

1. Wähle eine Trefferart. Die Liste zeigt zuerst die Fundorte mit den meisten Stufen. Ein Klick auf eine Zeile zeigt die vorgeschlagene Position und ihre Quelle. Über den Quellennamen öffnest du den Eintrag im Standardbrowser.
2. Unter **Abbaustellen** fasst die App verschiedene Schreibweisen und Fundjahre am selben Kartenpunkt derselben Quelle zusammen. Wähle eine oder mehrere Gruppen aus. Klappe unter der Karte die Fundorte auf, um einzelne Einträge auszunehmen. Das oberste Häkchen erfasst alle zur aktuellen Suche passenden Einträge, auch auf weiteren Seiten.
3. Unter **Orte und Gelände** und **Einzeln prüfen** wählst du jede Position separat aus. Bei mehreren Kandidaten kannst du die Punkte auf der Karte vergleichen. Ein Ortszentrum oder die Mitte einer Abbaufläche kann vom tatsächlichen Fundpunkt abweichen. Bei **Nur Umgebung** dient der Punkt ausschließlich zur Orientierung. Hier und bei **Ohne Treffer** kannst du die Position von Hand setzen.
4. **Meine Auswahl** zeigt die vorgemerkten Fundorte aus allen Gruppen. Erst **Auswahl übernehmen** und die anschließende Bestätigung speichern die Koordinaten mit ihrer Quelle. Die ursprünglichen Fundortnamen und bereits vorhandene Positionen bleiben erhalten.

**Letzte Übernahme rückgängig** entfernt auch nach einem Neustart die zuletzt übernommenen Positionen. Manuell geänderte Punkte bleiben bestehen. Die nächste erfolgreiche Übernahme ersetzt die vorherige Möglichkeit zum Rückgängigmachen.

Das [lokale Ortsverzeichnis](app/scripts/gazetteer.md) enthält öffentliche Auszüge aus [Wikidata](https://www.wikidata.org/wiki/Wikidata:Data_access), [GeoNames](https://www.geonames.org/export/) und [OpenStreetMap](https://www.openstreetmap.org/copyright). Die Auswahl ist unvollständig. Der OpenStreetMap-Auszug umfasst benannte Steinbrüche in drei Regionen Mitteleuropas. Der Namensabgleich und die Anzeige der Koordinaten funktionieren offline.

### Position von Hand eintragen

Wähle einen Fundort rechts in der Liste oder über einen Kreis. Klicke dann auf die Karte oder füge Breitengrad und Längengrad zusammen in **Koordinaten** ein. Die App versteht zum Beispiel `46,36; 8,19`, `46.36, 8.19` und `46°21′36″N 8°11′24″O`. Ziehe die orange Markierung zum Korrigieren. Erst **Position speichern** übernimmt die Position für alle Stufen an diesem Fundort. Über den Stift kannst du sie später bearbeiten oder entfernen.

OpenFreeMap liefert beim Öffnen online die Grundkarte. Daraus kann der Anbieter den angezeigten Kartenausschnitt ableiten. Die App sendet keine Sammlungszeilen, Fotos oder Ortsnamen an einen Geocoding-Dienst. Die manuelle Eingabe bleibt ohne Netz verfügbar.

## KI-Assistenten

Ein KI-Assistent wie Claude kann deine Sammlung auf Wunsch durchsuchen und Fragen dazu beantworten, etwa „Welche Fluorite aus dem Schwarzwald habe ich?“. Wenn du es erlaubst, kann er auch neue Stufen und Änderungen vorschlagen, Etiketten gestalten, Druckbögen vorbereiten und [Webgalerien als HTML speichern](#webgalerien-mit-einem-ki-assistenten). Die App bringt dafür einen lokalen Server für das [Model Context Protocol](https://modelcontextprotocol.io/) (MCP) mit.

1. Wähle unter **Einstellungen → Experimente → KI-Assistenten** den **Zugriff auf die Sammlung**. Er ist anfangs ausgeschaltet.
   - **Nur lesen:** Der Assistent beantwortet Fragen, zeigt dir Vorschauen von Fotos und Etiketten und kann einen HTML-Export vorab prüfen.
   - **Lesen und vorschlagen:** Er kann zusätzlich neue Stufen, Änderungen an Stufen und Fundorten, Etikettendesigns und Druckaufträge vorschlagen. Zum Speichern von Webgalerien braucht er außerdem deine Ordnerfreigabe.
2. Verbinde den Assistenten.
   - **Claude Desktop:** Klicke auf **Eintrag kopieren**. Öffne in Claude **Einstellungen → Entwickler → Konfiguration bearbeiten**, füge den Eintrag in die Datei ein und starte Claude neu. Enthält die Datei schon `mcpServers`, ergänze darin nur `crystal-journey`.
   - **Claude Code:** Klicke auf **Befehl kopieren** und führe ihn einmal im Terminal aus.
   - **Andere Programme** mit MCP-Unterstützung brauchen denselben Programmpfad und das Argument `--mcp`.
3. Stelle dem Assistenten eine Frage zu deiner Sammlung. Crystal journey muss dafür nicht geöffnet sein.

**Vorschläge.** Neue Stufen und Änderungen des Assistenten erscheinen in der Seitenleiste unter **KI-Vorschläge**, jeweils mit dem bisherigen und dem neuen Wert. In die Sammlung kommt nur, was du übernimmst. Ist die Nummer schon vergeben oder wurde die Stufe inzwischen geändert, bestätigst du den Vorschlag einzeln. Erwerb und Wert einer vorhandenen Stufe kann der Assistent nur ändern, wenn du sie einbezogen hast. Er kann keine Stufen löschen, keine Fotos hinzufügen und weder die Etikettenliste noch Dosengrößen ändern. Übernommene Änderungen lassen sich nicht automatisch rückgängig machen. Sichere deine Sammlung deshalb, bevor du viele auf einmal übernimmst.

**Fundorte.** So kannst du eine gemeinsame Position prüfen und ergänzen. Die ID und Messwerte im Beispiel stammen aus einer Testsammlung.

1. „Zeig mir alle Fundstellen ohne GPS-Koordinaten.“ Der Assistent ruft `search_localities({"coordinates":"missing"})` auf. Mit `query` grenzt er den Namen ein, mit `"coordinates":"present"` findet er gespeicherte Positionen. Ohne Filter sieht er alle Fundorte mit aktiven Stufen. Die Antwort enthält `total` und `offset`. Pro Seite kommen standardmäßig 25, mit `limit` höchstens 100 Fundorte. Für die nächste Seite erhöht er `offset` um die Zahl der gelesenen Treffer.
2. „Welche Stufen gehören zu Fundort 17?“ Mit `get_locality({"id":17})` prüft der Assistent Name, Land, Anzahl der Stufen, Koordinaten, Ortsquelle und Atlas-Link. `search_specimens({"locality_id":17})` zeigt die zugehörigen Stufen. Auch `get_specimen` liefert die `locality_id`.
3. „Trage für Testfundort 17 die Koordinaten aus meinem Feldbuch ein, 46,36° Nord und 8,19° Ost.“ Wenn der gespeicherte Name „Testfundort“ lautet, genügt einmal `suggest_locality_change({"id":17,"expected_name":"Testfundort","coordinates":{"lat":46.36,"lon":8.19}})`. Verwende nur eigene Angaben oder eine verlässliche Quelle für genau diese Fundstelle. Die ungefähren Gebietsmarkierungen der Karte zählen nicht als gespeicherte Koordinaten. Auch eine gespeicherte Position mit `position_source.kind` gleich `locality` beschreibt nur eine ungefähre Lage.
4. Prüfe unter **KI-Vorschläge → Fundorte** die bisherigen und die neuen Angaben. Über die Anzahl kannst du die verknüpften Stufen öffnen. **Für Fundort übernehmen** speichert die Änderung für alle gemeinsam, **Verwerfen** lässt die Sammlung unverändert. Die Sammelaktion zum Übernehmen überspringt Fundorte. Anschließend kann der Assistent die Position erneut abfragen.

Für eine Korrektur gibt der Assistent zusätzlich das gespeicherte Paar als `previous_coordinates` an. Zum Entfernen der Position verwendet er dieses Paar und `"clear_coordinates":true`. Den Mineralienatlas-Link kann er mit `mineralienatlas_url` ergänzen oder ändern und mit `"clear_mineralienatlas_url":true` entfernen. Eine reine Linkänderung erhält die Ortsquelle und die Möglichkeit, die automatische Zuordnung rückgängig zu machen. Eine neue Position ersetzt die automatische Zuordnung wie bei einer manuellen Korrektur. Haben sich die Fundortangaben oder die zugehörigen Stufen geändert, bleibt der Vorschlag offen. Das gilt auch, wenn die Anzahl der Stufen gleich geblieben ist. Lass den Assistenten den Fundort erneut prüfen.

Gehört dagegen nur **eine Stufe** an einen anderen Fundort, verwendet der Assistent wie bisher `suggest_changes` mit dem Feld `locality`. Die Position des bisherigen Fundorts bleibt dabei erhalten.

**Eigene Felder.** Unter **Einstellungen → Experimente → KI-Assistenten** kannst du **Eigene Felder einbeziehen** einschalten. Diese Freigabe ist anfangs aus und unabhängig von **Erwerb und Wert einbeziehen**. Sie umfasst alle eigenen Felder, auch ausgeblendete Spalten und später angelegte Felder. Prüfe vorher, ob du zum Beispiel den Aufbewahrungsort oder persönliche Notizen mit dem Anbieter teilen möchtest.

- „Welche eigenen Felder habe ich?“ Mit `list_custom_fields({})` erhält der Assistent die stabile ID, den Namen, den Typ (`number`, `text`, `multiline` oder `date`), die Einheit und die Anzahl aktiver Stufen mit einem Wert. Auch hier gibt es `limit`, `offset` und `total`. `get_specimen` und `search_specimens` liefern die ausgefüllten Werte als Text unter `custom_values`, jeweils mit der Feld-ID als Schlüssel.
- „Welche Fluorite muss ich noch wiegen?“ Wenn das Feld Gewicht die ID 3 hat, lautet die Abfrage `search_specimens({"mineral":"Fluorit","custom_filters":[{"field_id":3,"value":""}]})`. Mit `"exclude":true` im Filter findest du stattdessen bereits gewogene Stufen. Textfilter suchen nach Wortteilen, Zahlen- und Datumsfilter nach dem genauen Wert. Die Volltextsuche berücksichtigt nur freigegebene Angaben.
- „Ich habe für Stufe A10 42,5 g gemessen. Schlage das Gewicht vor.“ Nach Prüfung von Stufen-ID und Einheit kann der Assistent etwa `suggest_changes({"changes":[{"id":12,"custom_values":[{"field_id":3,"value":"42.5"}]}]})` verwenden. Dezimalzahlen stehen ohne Einheit im Wert, Daten im Format `JJJJ-MM-TT`. Eine leere Zeichenfolge entfernt den Wert, `"0"` bleibt eine Zahl. Nicht genannte Felder bleiben erhalten.
- Unter **KI-Vorschläge** siehst du die Änderungen mit Einheiten. Wurde ein betroffener Wert oder die Felddefinition inzwischen geändert, kann der Vorschlag nicht übernommen werden. Bitte den Assistenten um eine neue Abfrage. Eigene Felder anlegen, umbenennen oder löschen kannst nur du in der App.

**Etiketten.** Du kannst zum Beispiel sagen „Entwirf ein Etikett im Stil Kabinett mit dunkelgrünem Rahmen. Zeig es mir mit meiner Stufe A1. Plane anschließend für jede Stufe auf meiner Etikettenliste zwei Exemplare auf DIN A4.“

- `prepare_design` legt einen Entwurf unter **KI-Vorschläge → Etiketten** ab. Mit **Design speichern** übernimmst du ihn als neues, bearbeitbares Design. Gleichnamige Designs und dein Standard bleiben erhalten.
- `show_design` zeigt eine PNG-Vorschau mit einer Beispielstufe oder einer Stufe aus deiner Sammlung. Für die vier eingebauten Vorlagen genügt **Nur lesen**. Eigene gespeicherte Designs, Bilder und Links aus der Designbibliothek bleiben privat.
- `layout_print` plant einen separaten Druckauftrag für bis zu 100 Stufen. Die Auswahl oder die aktuelle Etikettenliste bestimmt die Reihenfolge. Individuelle Dosengrößen haben Vorrang. Unter **KI-Vorschläge → Etiketten** kannst du den Bogen und einzelne Etiketten prüfen, ein PDF speichern oder selbst drucken. Der Auftrag bleibt dort, bis du ihn entfernst. Deine Etikettenliste bleibt unverändert.

Solange der Entwurf unter **KI-Vorschläge** liegt, kann der Assistent seine `design_id` für Vorschauen und Druckaufträge verwenden. Wenn du den Entwurf speicherst oder verwirfst, behalten vorbereitete Druckaufträge ihre eigene Kopie. Die Sammelaktion zum Übernehmen überspringt Etikettendesigns und Druckaufträge.

**Datenschutz.** Was der Assistent abfragt, geht an seinen Anbieter, bei Claude an Anthropic. Er kann Nummer, Mineral, Paragenese, Ausprägung, Fundort samt Koordinaten, Ortsquelle und Atlas-Link, die Dosengröße, die Etikettenliste, Etikettenvorschauen, die Dateinamen der Fotos und Fotovorschauen mit höchstens 480 Pixeln lesen. Erwerbsart, Erwerbsquelle, Vorbesitz für Etiketten, Jahr, Preis und Wert erhält er erst mit **Erwerb und Wert einbeziehen**. Eigene Feldnamen, Typen, Einheiten und Werte erfordern **Eigene Felder einbeziehen**. Ausgeblendete Fotos, Dateipfade, der Papierkorb und die Originalzeilen des Imports bleiben immer privat. Freitexte liest er so, wie du sie eingetragen hast. Steht in der Ausprägung ein früherer Besitzer („ex. Coll. …“), erfährt er auch diesen Namen. Das Ausschalten gilt sofort. Bereits abgefragte Angaben kann die App nicht zurückholen.

- Starte den Assistenten nach einem Update von Crystal journey neu, damit er die neue Version verwendet.
- Der Eintrag enthält den Speicherort der App. Ziehe sie auf dem Mac deshalb zuerst nach „Programme“ und öffne sie dort. Wenn du die App oder das AppImage später verschiebst, kopiere den Eintrag erneut.
- macOS kann beim ersten Foto fragen, ob der Assistent auf den Fotoordner zugreifen darf. Ohne diese Erlaubnis sieht er keine Fotos.
- Hast du unter Linux `XDG_DATA_HOME` selbst gesetzt, ergänze die Variable im Eintrag unter `env`. Viele Programme geben sie sonst nicht weiter, und der Zugriff gilt als ausgeschaltet.

Der Assistent startet dasselbe Programm mit `--mcp` und spricht über stdin und stdout mit ihm ([`mcp.rs`](app/src-tauri/src/mcp.rs)). Die Datenbank wird dabei nur lesend geöffnet. Vorschläge landen als einzelne Dateien im Ordner `KI-Eingang` neben der Datenbank, in die Sammlung schreibt sie erst die App ([`proposals.rs`](app/src-tauri/src/proposals.rs)). Die leeren Dateien `KI-Zugriff.erlaubt`, `KI-Vorschlag.erlaubt`, `KI-Erwerb.erlaubt` und `KI-Eigene-Felder.erlaubt` im selben Datenordner steuern die Freigaben. Nur bei einer Ordnerfreigabe enthält `KI-HTML-Ordner.json` dort das Ziel für HTML-Exporte. Freigaben und offene Vorschläge gehören nicht zur Sicherung.

Bei jeder Wiederherstellung schaltet die App den KI-Zugriff und alle einzelnen Freigaben aus. Offene Vorschläge verschiebt sie neben die automatische Sicherheitskopie in den gleichnamigen Ordner mit der Endung `.KI-Eingang`. Sie können die wiederhergestellte Sammlung nicht verändern. Wenn du sie mit einem Assistenten bearbeiten möchtest, gib sie in den Einstellungen erneut frei.

### Webgalerien mit einem KI-Assistenten

„Zeig mir, wie groß eine Galerie meiner Fluorite aus der Grube Clara mit je einem Foto wäre. Speichere sie anschließend als einzelne HTML-Datei.“

1. Der Assistent sucht die Stufen mit `search_specimens`. Für `preview_html_export` genügt **Nur lesen**. Du erhältst eine Textvorschau der ersten drei Stufen, die Anzahl der Fotos, Hinweise auf fehlende Bilder und erkannte Pfade sowie beide Dateigrößen. Dabei entsteht noch keine dauerhafte Datei.
2. Zum Speichern wählst du unter **Einstellungen → Experimente → KI-Assistenten** die Option **Lesen und vorschlagen**. Klicke bei **Ordner für HTML-Exporte** auf **Ordner freigeben**. Wähle einen Ordner, in dem deine verbundenen Assistenten ohne weitere Rückfrage speichern dürfen.
3. `export_html` erstellt bei jedem Aufruf einen neuen Unterordner mit `index.html`. Öffne die Datei im Browser. Bei verlinkten Bildern gib den ganzen Unterordner weiter. **Freigabe aufheben**, der Wechsel zu **Nur lesen** oder **Aus** und eine Wiederherstellung entziehen die Erlaubnis. Bereits erstellte Galerien bleiben erhalten.

Beide Werkzeuge akzeptieren dieselben Angaben. Hier sind zwei Beispiel-IDs aus einer Testsammlung.

```json
{
  "specimen_ids": [2, 1],
  "title": "Fluorite aus der Grube Clara",
  "fields": ["code", "mineral", "place", "formula", "system"],
  "photos": "first",
  "resolution": 1600,
  "quality": 85,
  "style": "fluent",
  "embedded": true,
  "language": "de"
}
```

- Nur `specimen_ids` ist erforderlich. Gib 1 bis 100 verschiedene IDs in der gewünschten Reihenfolge an. Die Reihenfolge und der Inhalt richten sich nach dem jeweiligen Aufruf. Der Assistent übernimmt keine Häkchen aus dem App-Fenster.
- `style` unterstützt `fluent`, `plain` für Tabellen ohne CSS und `custom` mit einem zusätzlichen Feld `css`. Für Fotos gibt es `first`, `favorites`, `visible` und `none`. Die längste Bildkante darf 320 bis 3840 Pixel betragen, die JPEG-Qualität 40 bis 100. Mit `"embedded": false` liegen die Bildkopien neben der Seite in einem eigenen Ordner.
- Der Export verwendet nur ausgewählte Grunddaten, mitgelieferte Kenndaten und sichtbare Fotos. Erwerb, Wert, Vorbesitz, eigene Felder, genaue Koordinaten und lokale Änderungen an Kenndaten bleiben selbst bei weitergehenden Leserechten außen vor. Prüfe Freitexte, Titel, `description`, CSS einschließlich Kommentaren und sichtbare Bildinhalte vor dem Teilen.
- Beide Werkzeuge verarbeiten Bilder lokal und übermitteln dem Assistenten keine Bilddaten oder absoluten Pfade. `can_export` zeigt die Ordnerfreigabe an. Nach dem Speichern nennt `relative_path` die Datei relativ zu diesem Ordner. Es erfolgt kein Upload.

**English** · Use `search_specimens` to select 1–100 distinct IDs in order. With **Read only**, `preview_html_export` returns a text sample, photo counts and both file sizes. To save, select **Settings → Experiments → AI assistants → Read and suggest → HTML export folder → Allow folder**. Connected assistants can then run `export_html` with the same arguments without asking again. Use `"language": "en"` for English labels. Each call creates a new subfolder with `index.html`. Keep the folder together for linked images. Only public fields, built-in facts and visible photos are available. Review free text, CSS and images before sharing. Neither tool uploads files or returns image data or absolute paths. **Revoke access** stops new exports and keeps existing files.

## Lokale Daten

| System | Datenbank |
|---|---|
| macOS | `~/Library/Application Support/de.mineraldb.sammlung/Mineralien.sqlite` |
| Windows | `%LOCALAPPDATA%\de.mineraldb.sammlung\Mineralien.sqlite` |
| Linux | `~/.local/share/de.mineraldb.sammlung/Mineralien.sqlite` bzw. `$XDG_DATA_HOME/de.mineraldb.sammlung/Mineralien.sqlite` |

SQLite mit FTS5, getrennten Fundorten und Fotoverweisen. Jede Stufe hat eine eigene ID. Der Import ermittelt das Land anhand des letzten Ortsbestandteils und der [Zuordnungstabelle](app/src-tauri/src/countries.json). Erwerbsart, Quelle und Jahr sind Näherungen aus den Altspalten. Unklare Freitexte bleiben im Originaldatensatz erhalten. Geldwerte werden in ganzen Pfennigen bzw. Cent gespeichert.

**Datenbankversion 9 (seit Crystal journey 1.3.0).** Eine endgültig gelöschte Stufen-ID wird nicht erneut vergeben. Offene Änderungen an bestehenden Stufen und Fundorten aus älteren Versionen müssen deshalb neu vorgeschlagen werden. SQLite-Sicherungen enthalten alle eigenen Felder, ihre Werte und die Auswahl der sichtbaren Spalten. Ebenfalls enthalten sind Etikettenliste, Dosengrößen, Vorbesitz und eigene Designs mit Logos und Standardauswahl. Die App übernimmt bisher auf diesem Gerät gespeicherte Designs beim ersten Start. Nicht lesbare Einträge bleiben erhalten und können unter **Designs** als Originaldaten gesichert werden. Die Geräteinstellungen für Papier und Druck sind von der Datenbanksicherung ausgenommen.

**Datenbankversion 10 (seit Crystal journey 1.4.0)** ergänzt eine Tabelle für eigene Kenndaten. Beim ersten Öffnen einer Sammlung der Versionen 1 bis 9 erstellt die App neben `Mineralien.sqlite` eine vollständige SQLite-Kopie im bisherigen Format. Ihr Name beginnt mit `Vor-Migration-v`, gefolgt von der alten Datenbankversion und einem Zeitstempel. Plane dafür mindestens den Platz einer weiteren Datenbank ein. Wie andere Sicherungen enthält diese Kopie private Daten und die Pfade zu den Fotos. Sichere die Fotodateien separat.

Scheitert die Sicherung, bricht das Update der Datenbank ab. Alle nötigen Schemaänderungen laufen in einer gemeinsamen SQLite-Transaktion. Erst nach Prüfung von Tabellen, Datenbankintegrität und Verweisen übernimmt die App das neue Schema. **Ältere App-Versionen können Version 10 nicht öffnen.** Für einen Wechsel zurück brauchst du die Kopie aus der bisherigen Version. Spätere Änderungen sind darin nicht enthalten.

Eine Wiederherstellung ersetzt die gesamte Sammlung. Die App prüft die gewählte Sicherung, aktualisiert zunächst eine temporäre Kopie und sichert die bisherige Sammlung vor dem Ersetzen. Die gewählte Datei bleibt unverändert. Sicherungen vor Version 10 enthalten keine eigenen Kenndaten, vor Version 8 keine eigenen Felder und vor Version 7 keine Etikettendaten.

## Fotoindex

Der Fotoindex ist optional. Wähle unter **Einstellungen → Fotos** einen Fotoordner und starte **Fotos zuordnen**. Die App durchsucht den Ordner samt Unterordnern nach JPG, PNG und WebP. Für jede Datei prüft sie die folgenden Regeln der Reihe nach.

1. Steht der Dateiname im alten Fotoverweis einer Stufe, gehört das Foto zu dieser Stufe. Der alte Verweis gilt auch dann, wenn der Dateiname mit einer anderen Nummer beginnt. Nennen mehr als drei Stufen den Namen, ist er zu allgemein (etwa „01“) und diese Regel entfällt.
2. Sonst zählt die Nummer am Anfang des Dateinamens. Gesucht wird die längste bekannte Nummer, auf die ein Leerzeichen oder das Ende des Namens folgt. „-1“ trifft deshalb nicht „-10“, und Nummern mit Leerzeichen bleiben ganz.
3. Ist die Nummer mehrfach vergeben, entscheidet der Rest des Dateinamens. Er wird mit Mineral, Fundort und Paragenese der Stufen verglichen, und nur ein eindeutig bester Treffer gilt.

Was danach offen bleibt, lässt sich als Excel-Liste (`.xlsx`) speichern und über „Foto hinzufügen“ von Hand verknüpfen. Die Meldung nach dem Lauf nennt, wie viele Fotos jede Regel zugeordnet hat.

Der Lauf lässt sich beliebig wiederholen. Fotos, die schon mit einer Stufe verknüpft sind, fasst er nicht an, gleich ob die Verknüpfung vom Import, von Hand oder aus einem früheren Lauf stammt. Eine Korrektur von Hand bleibt deshalb erhalten. Er entfernt bei aktiven Stufen alle Verknüpfungen, deren Datei es nicht mehr gibt, auch von Hand angelegte. Verknüpfungen im Papierkorb bleiben bis zur endgültigen Löschung reserviert. Ist der Fotoordner nicht erreichbar oder enthält er keine Fotos, ändert der Lauf nichts. Verknüpfungen auf ein nicht angeschlossenes Laufwerk bleiben unter Windows erhalten. Eine von Hand entfernte Verknüpfung kehrt beim nächsten Lauf nur zurück, wenn das Foto danach mit keiner Stufe mehr verknüpft ist.

## Entwicklung

Benötigt werden Node.js ab 22.12, npm, Rust und die [nativen Voraussetzungen für Tauri 2](https://v2.tauri.app/start/prerequisites/). Die Oberfläche verwendet React, TypeScript, Fluent UI React v9 und MapLibre GL JS. Alle Befehle ab Projektwurzel.

```sh
cd app
npm ci
npm run check
npm test
npm start
```

`npm start` öffnet die Desktop-App mit dem lokalen Vite-Server. Die Entwicklungs-App verwendet dieselbe Datenbank wie die gepackte App. Für Tests erzeugt Rust separate temporäre Datenbanken. Der Bestandstest läuft, wenn die lokale ODS-Datei vorliegt.

### Mineralische Kenndaten aktualisieren

Der mitgelieferte [Datenbestand](app/src/minerals.json) stammt aus [Wikidata](https://www.wikidata.org/wiki/Wikidata:Licensing) (CC0). Das Skript [minerals.mjs](app/scripts/minerals.mjs) fragt deutsche Namen und Synonyme, [englische Namen](app/src/mineralNames.en.json), Formeln (P274), Kristallsysteme (P556) und Härtewerte einschließlich der Bereichsgrenzen (P1088) ab. Für Calcit und Apatit verwendet es die [Referenzwerte der Mohs-Skala](https://www.nps.gov/articles/mohs-hardness-scale.htm). Die widersprüchliche Angabe „hexagonal“ bei [Talk](https://handbookofmineralogy.org/pdfs/talc.pdf) wird ausgelassen. Führt Wikidata einen Namen ohne Suffix wie „Fluorapophyllit“ nur bei einer von mehreren Arten als Synonym, übernimmt das Skript ihn für alle Arten mit diesem Stamm. So bleibt er mehrdeutig und zeigt keine Kenndaten.

Die [Systematik](app/scripts/classifications.md) und die [weiteren Eigenschaften und Referenzdaten](app/scripts/properties.md) ergänzen den Katalog über die Wikidata-Kennung. Die [chemische Zusammensetzung](app/scripts/composition.md) wird lokal berechnet.

Für einen neuen Datenabzug im Verzeichnis `app` mit Internetzugang zuerst `node scripts/minerals.mjs` ausführen und danach die beiden Skripte für Systematik und Eigenschaften mit demselben frischen Cache-Ordner aufrufen. Abschließend `npm run test:js` ausführen und die Änderungen prüfen. Die Abfragen enthalten keine Sammlungsdaten. Build und App verwenden die mitgelieferten Dateien.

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
# Auf Linux mit WebKitGTK 4.1, patchelf und xdg-utils
npm run tauri build -- --bundles appimage
```

Die Ausgabe liegt unter `app/src-tauri/target/release/bundle/`. [Prüfprotokoll](design-qa.md) und [Designentscheidungen](research/00-zusammenfassung.md).

### Pipeline, Release und Updates

Für jedes Release in [CHANGELOG.md](CHANGELOG.md) einen Abschnitt im Format `## Version – Datum` ergänzen. Die Versionsnummer ohne `v` schreiben. Der Workflow stellt diesen Abschnitt den automatisch erstellten GitHub-Notizen voran.

Für die Update-Vorschau bekommt jede neue Funktion eine kurze Überschrift mit englischer Übersetzung, etwa `### Kenndaten bearbeiten <!-- en: Edit mineral properties -->`. Die App zeigt die ersten drei Titel in der gewählten Sprache. Unter `### Fehlerbehebungen` zählt jeder nicht eingerückte Listenpunkt mit `- ` als ein behobener Fehler. Das Skript übernimmt diese Angaben für genau die getaggte Version als `preview` in `latest.json`. Fehlen beide Angaben, bleibt das Update ohne Vorschau verfügbar.

[`.github/workflows/app.yml`](.github/workflows/app.yml) prüft jeden Push auf `main` und jeden Pull Request, der `app/` ändert: Formatierung, Lint, Typen, Tests, `cargo fmt` und `clippy`. Gebaut wird nur beim manuellen Start (Bundles als Artefakte am Lauf) und bei einem Tag. Ein Release entsteht aus einem Tag. Vorher die Version in `app/package.json`, `app/src-tauri/Cargo.toml` und `app/src-tauri/tauri.conf.json` zusammen anheben, beide Lockdateien aktualisieren und die Änderungen committen.

```sh
tag=v$(node -p "require('./app/src-tauri/tauri.conf.json').version")
git tag "$tag"
git push origin "$tag"
```

Der Lauf bricht ab, wenn der Tag nicht zur Version passt. Er baut den Windows-Installer, die macOS-App und das Linux-AppImage. Unter Ubuntu 22.04 startet er das AppImage auf einem virtuellen Desktop und prüft, ob Fenster und Datenbank erscheinen. Auf allen drei Systemen stellt [`test-mcp.mjs`](app/scripts/test-mcp.mjs) dem fertigen Programm Anfragen wie ein KI-Assistent. Der Lauf signiert die Update-Pakete und hängt sie samt `latest.json` ([`updater-manifest.mjs`](app/scripts/updater-manifest.mjs)) an das Release. Ein Bindestrich im Tag (`v0.3.0-beta.1`) macht daraus eine Vorabversion. Die erreicht keine installierte App, denn die liest `releases/latest/download/latest.json` (`plugins.updater.endpoints`).

Das Update übernimmt `tauri-plugin-updater` in Rust (`check_update` und `install_update` in [`main.rs`](app/src-tauri/src/main.rs)). Es prüft jedes Paket gegen `plugins.updater.pubkey`. Der private Schlüssel liegt in `~/.tauri/mineraldb.key`, das Passwort daneben in `mineraldb.key.password`, beides außerdem in den Repository-Secrets `TAURI_SIGNING_PRIVATE_KEY` und `TAURI_SIGNING_PRIVATE_KEY_PASSWORD`. **Den Schlüssel sicher aufheben: Geht er verloren, kann keine installierte App mehr aktualisiert werden.** Die Update-Pakete schaltet erst `--config src-tauri/tauri.updater.conf.json` ein, ein lokales `npm run tauri build` braucht den Schlüssel deshalb nicht.

Testen lässt sich das Update nur mit zwei echten Releases: eins installieren, das nächste veröffentlichen, die installierte App starten. `npm start` spielt nichts ein.
