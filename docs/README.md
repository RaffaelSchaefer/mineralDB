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

Die [deutschen](screenshots/de/) und [englischen](screenshots/en/) Screenshots zeigen den Etiketteneditor und die Druckvorschau von Crystal journey 1.1.0. Die übrigen Ansichten stammen aus Version 1.0. Alle sichtbaren Mineralfotos stammen von Klaus Schäfer. Die Beispielnummern, Einträge und QR-Links dienen der Demonstration. Für die tatsächlichen Sammlungsangaben gilt die Tabelle oben.

The [English screenshots](screenshots/en/) show the label designer and print preview in Crystal journey 1.1.0. The other views show version 1.0. The collection data and QR links are examples. All mineral photographs are © Klaus Schäfer and used with permission. The table above lists the original photographs, fields of view and collections.

Die Kartenansichten verwenden [OpenFreeMap](https://openfreemap.org/), [OpenMapTiles](https://openmaptiles.org/) und Daten von [© OpenStreetMap-Mitwirkenden](https://www.openstreetmap.org/copyright).

Die Formeln stammen aus den [Kenndaten der App](../app/src/minerals.json) auf Basis von Wikidata. Die Schrift [Manrope](assets/manrope-license.txt) steht unter der SIL Open Font License 1.1.
