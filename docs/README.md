# Crystal journey auf GitHub Pages

GitHub Pages veröffentlicht die [Projektseite](https://raffaelschaefer.github.io/mineralDB/) direkt aus dem Verzeichnis `docs` auf `main`. Die statische Seite benötigt keinen Build. Für die lokale Vorschau im Projektverzeichnis `python3 -m http.server 8000 --bind 127.0.0.1 --directory docs` starten und [localhost](http://127.0.0.1:8000/) öffnen.

Die Downloadlinks in [index.html](index.html) funktionieren ohne JavaScript. [site.js](site.js) fragt beim Aufruf das neueste stabile GitHub-Release ab und aktualisiert beide Links, die Version und die Dateigrößen zusammen, wenn beide Installer vorliegen. Bei einer neuen Version auch die statischen Angaben für den Offline-Fall nachziehen.

## Bildnachweise

Die vier Mikrofotografien vom Steinbruch Caspar am Bellerberg in der Eifel sind © Klaus Schäfer. Die Verwendung für Crystal journey erfolgt mit seiner Genehmigung. Die Links führen zu den Originaleinträgen im [Mineralienatlas](https://www.mineralienatlas.de/wiki/de/Medienbibliothek). Die Bildbreite bezieht sich jeweils auf das vollständige Foto.

| Aufnahme | Bildbreite | Sammlung und Nummer |
|---|---:|---|
| [Titanit](https://www.mineralienatlas.de/lexikon/index.php/Bildanzeige?pict=1706553199) | ca. 1,9 mm | Lithothek der Münchener Micromounter, A018291 |
| [Mullit](https://www.mineralienatlas.de/lexikon/index.php/Bildanzeige?pict=1706553580) | ca. 4,5 mm | Lithothek der Münchener Micromounter, A008256 |
| [Wollastonit](https://www.mineralienatlas.de/lexikon/index.php/Bildanzeige?pict=1706553674) | ca. 2,3 mm | Lithothek der Münchener Micromounter, A008254 |
| [Quarz](https://www.mineralienatlas.de/lexikon/index.php/Bildanzeige?pict=1735835454) | ca. 1 mm | Günther Blaß, BB0494 |

Die [App-Aufnahmen](fundorterkennung/README.md#bildnachweise) zeigen eine fiktive Beispielsammlung mit gemeinfreien Fotos von Dave Dyet und Géry Parent. Die Kartenansichten verwenden [OpenFreeMap](https://openfreemap.org/), [OpenMapTiles](https://openmaptiles.org/) und Daten von [© OpenStreetMap-Mitwirkenden](https://www.openstreetmap.org/copyright).

Die Formeln stammen aus den [Kenndaten der App](../app/src/minerals.json) auf Basis von Wikidata. Die Schrift [Manrope](assets/manrope-license.txt) steht unter der SIL Open Font License 1.1.
