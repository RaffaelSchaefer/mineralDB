# Ortsverzeichnisse für die Fundstellenkarte

Stand des Abzugs ist der 21. Dezember 2026. Die drei `.json.gz`-Dateien unter
`src/gazetteer` sind eigenständige, lokal durchsuchbare Auszüge. Die App
benötigt für den Namensabgleich weder einen API-Schlüssel noch einen Server.

## Datenformat

Jede Datei enthält ein gzip-komprimiertes UTF-8-JSON-Array. Die Zeilen haben
die Form `[id, name, land, breitengrad, längengrad, klasse, typ, admin1, admin2, weitereNamen]`.
Koordinaten sind Zahlen in Dezimalgrad, die weiteren Namen eine Liste von
Zeichenketten. Alle übrigen Felder sind Zeichenketten. Das Land steht als
zweistelliger Code, fehlende Verwaltungscodes als leere Zeichenkette.
Die Kennungen stammen ausschließlich aus der jeweiligen öffentlichen Quelle.

`countries.json` ordnet den Ländernamen aus `mapLabels.json` und ergänzenden
Schreibweisen zweistellige Ländercodes zu. Ein fester Satz von Codes sorgt
dafür, dass die Zuordnung unabhängig von Sprachpaketen und Betriebssystem bleibt.

## Datenpflege

- [Wikidata](https://www.wikidata.org/wiki/Wikidata:Data_access) (CC0).
  Weltweite Abfrage zu Bergwerken (Q820477), Steinbrüchen (Q188040) und
  ausgewählten Unterklassen mit Koordinaten (P625). Namen und Aliasse stammen
  aus mehreren Sprachen. Deutsche Namen haben Vorrang. Der Typ ist die
  Wikidata-Kennung der Klasse. Bei abweichenden Koordinaten kann eine
  Objektkennung mehrfach vorkommen.
- [OpenStreetMap](https://www.openstreetmap.org/copyright)
  (© OpenStreetMap-Mitwirkende, [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/)).
  Drei regionale Overpass-Abzüge von `nwr[landuse=quarry][name]` mit
  `out center`. Grenzen in der Reihenfolge Süd, West, Nord, Ost sind
  `45.8,5.9,47.9,10.5`, `47.3,5.6,51.25,10.5` und `45.25,10.5,50.75,16.9`.
  Objekte nach Elementtyp und ID zusammenführen, zusätzlich `name:de`,
  `alt_name` und `old_name` berücksichtigen. Mittelpunkte von Flächen
  können vom tatsächlichen Fundpunkt abweichen.
- [GeoNames](https://www.geonames.org/export/)
  ([CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)).
  Aus `allCountries.zip` weltweit die Typen `MN`, `MNAU`, `MNC`, `MNCR`,
  `MNCU`, `MNFE`, `MNN`, `MNQ` und `MNQR`, die erste Verwaltungsebene,
  Hauptstädte und Siedlungen ab 100.000 Einwohnern übernehmen.
  Weitere Orte und Geländeformen anhand der lokal benötigten Namensbestandteile
  auswählen. Gleichnamige Orte für die Prüfung von Mehrdeutigkeiten behalten.
  Nur Originalfelder und Namensvarianten aus GeoNames als Grundlage verwenden.

Für Wikidata und OpenStreetMap werden Landes- und Regionscodes anhand der
Koordinaten mit [Natural Earth](https://www.naturalearthdata.com/) (Public
Domain, Admin 0 und 1, Maßstab 1:10 Mio.) und den Verwaltungscodes von
GeoNames ergänzt. Widerspricht das bei Wikidata genannte Land der räumlichen
Zuordnung, entfällt der Eintrag. Ohne zuordenbares Land, gültige Koordinaten
oder Quellkennung entfällt ein Datensatz ebenfalls. Bergwerke und Steinbrüche
erhalten einheitlich die Klasse `M`, die anderen Einträge behalten ihre
GeoNames-Klasse. Öffentliche Namen in nichtlateinischen Schriften erhalten
für die Suche zusätzliche maschinelle Umschriften mit Unidecode. Angezeigt
wird der jeweilige Originalname. Die Dateien getrennt und ohne Zeitstempel
komprimieren.
