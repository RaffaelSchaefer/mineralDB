# Crystal journey auf GitHub Pages

GitHub Pages veröffentlicht die [Projektseite](https://raffaelschaefer.github.io/mineralDB/) direkt aus dem Verzeichnis `docs` auf `main`. Die statische Seite benötigt keinen Build. Für die lokale Vorschau im Projektverzeichnis `python3 -m http.server 8000 --bind 127.0.0.1 --directory docs` starten und [localhost](http://127.0.0.1:8000/) öffnen.

[Deutsch](index.html) und [Englisch](en/index.html) sind eigenständige HTML-Seiten und teilen sich [site.css](site.css) und [site.js](site.js). Der Sprachwechsel bleibt auch auf kleinen Bildschirmen zugänglich. Die Navigation, die Auswahl der App-Ansicht und die Downloadlinks funktionieren auch ohne JavaScript.

Bei Änderungen an CSS oder JavaScript den Versionsparameter `?v=` der geänderten Datei in beiden HTML-Seiten erhöhen. So laden Browser auch bei einem erneuten Besuch die passende Version.

[site.js](site.js) fragt beim Aufruf das neueste stabile GitHub-Release ab. Erst wenn EXE, DMG und AppImage vorliegen, aktualisiert es alle drei Links, die Version, die Dateigrößen und die Linux-Befehle gemeinsam. Bei einer neuen Version in beiden HTML-Dateien auch die statischen Links, die Versionsnummer, die Dateigrößen und den AppImage-Dateinamen in den FAQ aktualisieren.

## Bildnachweise

Die vier Mikrofotografien vom Steinbruch Caspar am Bellerberg in der Eifel sind © Klaus Schäfer. Die Verwendung für Crystal journey erfolgt mit seiner Genehmigung. Die Links führen zu den Originaleinträgen im [Mineralienatlas](https://www.mineralienatlas.de/wiki/de/Medienbibliothek). Die Bildbreite bezieht sich jeweils auf das vollständige Foto.

| Aufnahme | Bildbreite | Sammlung und Nummer |
|---|---:|---|
| [Titanit](https://www.mineralienatlas.de/lexikon/index.php/Bildanzeige?pict=1706553199) | ca. 1,9 mm | Lithothek der Münchener Micromounter, A018291 |
| [Mullit](https://www.mineralienatlas.de/lexikon/index.php/Bildanzeige?pict=1706553580) | ca. 4,5 mm | Lithothek der Münchener Micromounter, A008256 |
| [Wollastonit](https://www.mineralienatlas.de/lexikon/index.php/Bildanzeige?pict=1706553674) | ca. 2,3 mm | Lithothek der Münchener Micromounter, A008254 |
| [Quarz](https://www.mineralienatlas.de/lexikon/index.php/Bildanzeige?pict=1735835454) | ca. 1 mm | Günther Blaß, BB0494 |

Die [deutschen](screenshots/de/) und [englischen](screenshots/en/) Screenshots zeigen den Willkommensbildschirm und den Import aus Version 1.6.1 und die App-Tour aus 1.5.0 mit Beispieldaten. Die Update-Vorschau verwendet das Änderungsprotokoll von 1.5.0. Die Einstellungen für eigene Felder stammen aus Version 1.3.0, die Karte aus Version 1.0. Die Stufennummern, Sammlungsdaten und QR-Links sind Beispiele. Für die tatsächlichen Sammlungsangaben gilt die Tabelle oben.

The [English screenshots](screenshots/en/) show the welcome screen and import wizard in version 1.6.1, the app tour in 1.5.0, custom field settings in 1.3.0 and the map in 1.0. The collection data and QR links are examples. All mineral photographs are © Klaus Schäfer and used with permission. The table above lists the original photographs, fields of view and collections.

Die Kartenansichten verwenden [OpenFreeMap](https://openfreemap.org/), [OpenMapTiles](https://openmaptiles.org/) und Daten von [© OpenStreetMap-Mitwirkenden](https://www.openstreetmap.org/copyright).

Die Formeln stammen aus den [Kenndaten der App](../app/src/minerals.json) auf Basis von Wikidata. Die Schrift [Manrope](assets/manrope-license.txt) steht unter der SIL Open Font License 1.1.

## Interaktive Beispiele

Die sechs Screenshots der App-Tour haben das Format 16:10 (2560 × 1600 Pixel). Die Ansichten sind über die Schaltflächen unter der Vorschau erreichbar. Auf dem Desktop lassen sich die vier Hauptbereiche zusätzlich über die Seitenleiste im Screenshot öffnen. Beim Ersetzen der Screenshots auch die Klickflächen in `.shortcuts` und `.hotspot` prüfen. Die Großansicht zeigt die unveränderten Screenshots.

Der [Import](index.html#import) zeigt drei Dialoge mit den Beispieldateien [Bellerberg.csv](assets/Bellerberg.csv) und [Bellerberg-en.csv](assets/Bellerberg-en.csv). Beide Dateien enthalten vier erfundene Datensätze in UTF-8 mit Semikolon. Für neue Aufnahmen beim ersten Start in einer leeren Testsammlung „Tabelle importieren“ wählen, die jeweilige Datei öffnen, die vorgeschlagene Zuordnung übernehmen und die Dialoge in beiden Sprachen aufnehmen. Die drei Bilder lassen sich unabhängig von der App-Tour mit den Pfeiltasten durchblättern.

Die Beispielgalerien auf [Deutsch](gallery.html) und [Englisch](en/gallery.html) basieren auf der HTML-Exportvorschau von 1.5.0 für dieselben vier Beispielstufen. Beide Seiten nutzen die vorhandenen WebP-Fotos und ein [gemeinsames Stylesheet](assets/gallery.css) mit den [Galerie-Stilen der App](../app/src-tauri/src/html_export/gallery.css) und dem dunklen Farbschema des Exports. Der Link zurück zur Projektseite ergänzt die Ausgabe. Beim Aktualisieren beide Ansichten und die Fotovergrößerung prüfen.

Die [Höhenlinien](assets/bellerberg.svg) stammen aus [Mapzen Terrain Tiles](https://registry.opendata.aws/terrain-tiles/), abgerufen am 26.12.2026, Kachel [N50E007](https://s3.amazonaws.com/elevation-tiles-prod/skadi/N50/N50E007.hgt.gz). Der Ausschnitt um den Bellerberg ist gedreht, geglättet, eingefärbt und an das Seitenformat angepasst. [Quellen und Namensnennung](https://github.com/tilezen/joerd/blob/master/docs/attribution.md) für den Ausschnitt

- Europe terrain data produced using Copernicus data and information funded by the European Union - EU-DEM layers
- Global GMTED2010 and SRTM terrain data courtesy of the U.S. Geological Survey

Das [Suchbeispiel](assets/minerals.json) zeigt Formel, Kristallsystem und Mohs-Härte aus dem lokalen Wikidata-Bestand der App. Die Kristallsymbole entsprechen [Crystal.tsx](../app/src/Crystal.tsx). Der Browser lädt die Daten beim Annähern an den Abschnitt, Suchbegriffe bleiben im Browser. Das Beispiel umfasst eine einfache Namenssuche, die Desktop-App bietet zusätzlich weitere Datenfelder und Schreibvarianten. Nach einer Aktualisierung des Katalogs im Projektverzeichnis ausführen und die Zahl der Einträge in beiden Sprachfassungen prüfen.

```sh
node - <<'JS'
const { entries } = require('./app/src/minerals.json');
const { names } = require('./app/src/mineralNames.en.json');
const rows = entries.map(({id, name, formula, system, mohs, aliases}) =>
  [id, name, names[id], formula, system, mohs, ...aliases]);
require('node:fs').writeFileSync('docs/assets/minerals.json', JSON.stringify(rows));
console.log(rows.length);
JS
```

Die [Etikettenmuster](assets/labels/) zeigen den Beispieleintrag M-2043 mit Titanit, Sanidin, keilförmig, Bellerberg, Eifel, Deutschland. Die vier Vorlagen und drei Größen wurden mit dem [Etiketteneditor](../app/src/labels/design.ts) und der [PDF-Ausgabe](../app/src/labels/pdf.ts) der App gerendert. Die WebP-Vorschauen haben 20 Pixel pro Millimeter. Die A4-Musterbögen [Deutsch](assets/labels/de/samples.pdf) und [Englisch](assets/labels/en/samples.pdf) enthalten alle zwölf Druckmuster in Originalgröße mit Schnittmarken und einer Kontrolllinie von 50 mm. Die QR-Codes auf dem Musterbogen enthalten M-2043.
