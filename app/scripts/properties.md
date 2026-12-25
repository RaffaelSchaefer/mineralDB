# Weitere mineralische Kenndaten

Die App liest die mitgelieferten Referenzdaten offline. Die Wikidata-Kennung
verbindet die [zusätzlichen Eigenschaften](../src/properties.json) mit dem
[Grundkatalog](../src/minerals.json). Der Abzug vom 25. Dezember 2026 enthält
für 6.305 Einträge mindestens eine zusätzliche Angabe. Die Auswahl der
angezeigten Felder bleibt in den Geräteeinstellungen. Die Werte beschreiben
Mineralarten und sind keine Messungen an den eigenen Stufen.

## Herkunft und Verarbeitung

- [Wikidata](https://www.wikidata.org/wiki/Wikidata:Licensing) unter
  [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/deed.de)
  liefert IMA-Nummer (P484), IMA-Status (P579), Symbol (P10113),
  Kristallklasse (P589), Raumgruppe (P690, P9733) und Dichte (P2054).
  Die Zuordnung setzt die Klasse Mineralart (P31, Q12089225) voraus.
  Bei Raumgruppen und Status können mehrere Werte erscheinen. Uneindeutige
  Nummern, Symbole, Kristallklassen und Dichten entfallen. Die Dichte wird
  in g/cm³ angezeigt, ggf. aus kg/m³ umgerechnet. Intervallgrenzen bleiben
  erhalten. Das Leerstellenzeichen im IMA-Symbol Nbix-□ folgt dem
  [CNMNC Newsletter 71](https://ejm.copernicus.org/articles/35/75/2023/).
- Die Autorinnen und Autoren der deutschsprachigen Wikipedia liefern über
  die [Infobox Mineral](https://de.wikipedia.org/wiki/Vorlage:Infobox_Mineral)
  kurze Angaben zu Farbe, Strichfarbe, Glanz und Transparenz sowie
  Gitterparameter und Formeleinheiten pro Elementarzelle. Das Skript entfernt
  Verweise und Markierungen, prüft die Schreibweise und ergänzt Einheiten.
  Ungültige und komplexe Werte bleiben unberücksichtigt. In der Datei
  verweist `revision` auf die verwendete Fassung. Über die Versionsgeschichte
  unter `https://de.wikipedia.org/w/index.php?oldid=NUMMER` sind die
  Mitwirkenden einsehbar, beispielsweise bei
  [Pyrit](https://de.wikipedia.org/w/index.php?oldid=271322834).
  Der kombinierte Datenauszug steht unter
  [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/deed.de).

## Messreihen und Modelle

Die [Messreihen](../src/mineralPatterns.ts) stammen aus dem
[Handbook of Mineralogy](https://www.handbookofmineralogy.org/) der
Mineralogical Society of America. Zu jeder Art gehören die sieben
veröffentlichten Röntgenbeugungslinien einer synthetischen Probe mit
Netzebenenabstand in Å und relativer Intensität. Für die folgenden acht
Minerale liegen zusätzlich Reflexionswerte von 400 bis 700 nm in Schritten
von 20 nm vor. Der Linienzug verbindet die Stützstellen, das Ablesen
beschränkt sich auf die Messpunkte.

- [Pyrit](https://www.handbookofmineralogy.org/pdfs/pyrite.pdf),
  [Silber](https://www.handbookofmineralogy.org/pdfs/silver.pdf),
  [Gold](https://www.handbookofmineralogy.org/pdfs/gold.pdf),
  [Kupfer](https://www.handbookofmineralogy.org/pdfs/copper.pdf)
- [Galenit](https://www.handbookofmineralogy.org/pdfs/galena.pdf),
  [Magnetit](https://www.handbookofmineralogy.org/pdfs/magnetite.pdf),
  [Sphalerit](https://www.handbookofmineralogy.org/pdfs/sphalerite.pdf),
  [Cuprit](https://www.handbookofmineralogy.org/pdfs/cuprite.pdf)

Weitere Beugungsdaten liegen für
[Quarz](https://www.handbookofmineralogy.org/pdfs/quartz.pdf),
[Fluorit](https://www.handbookofmineralogy.org/pdfs/fluorite.pdf),
[Calcit](https://www.handbookofmineralogy.org/pdfs/calcite.pdf) und
[Halit](https://www.handbookofmineralogy.org/pdfs/halite.pdf) vor.
Für alle zwölf Arten haben die gemessene Dichte, Gitterparameter und Z
aus dem jeweiligen Datenblatt Vorrang. Bei Quarz gilt der Wert für
Kristalle, bei Fluorit der Bereich ohne erhöhte Gehalte an Seltenen Erden.
Ziffern in Klammern am Ende einer Maßangabe bezeichnen die Unsicherheit
der letzten Stellen. Bei gediegenem Silber, Gold und Kupfer kommen die
optischen Angaben aus denselben Datenblättern.

Die [Kristallmodelle](../src/morphology/forms.ts) werden lokal aus
geometrischen Formen berechnet. Die Formen orientieren sich am Abschnitt
„Crystal Data“ des Handbuchs und an Untersuchungen zu
[Pyrit](https://www.mdpi.com/2073-4352/10/6/535) und
[Granat](https://www.mdpi.com/2075-163X/12/7/845). Die Farben und
Proportionen sind illustrativ. Für Arten ohne eigene Zuordnung zeigt
die App nach Möglichkeit ein gekennzeichnetes Beispiel für das Kristallsystem.

## Abzug erneuern

Nach der Aktualisierung des Grundkatalogs in `app` einen neuen Cache-Ordner
verwenden. Der erste Lauf liefert die Artikelversionen aus der
[Systematik](classifications.md). Der zweite verwendet diese Versionen und
ergänzt die Wikidata-Abfragen. Beide Skripte lesen nur öffentliche Daten.

```sh
node scripts/classifications.mjs /tmp/mdb-codes
node scripts/properties.mjs /tmp/mdb-codes
npm run test:js
```

Der zweite Lauf speichert zusätzlich die Dateien `properties-metadata.json`,
`properties-names.json` und `properties-density.json` im Cache. Bereits
vorhandene Antworten werden wiederverwendet. Messreihen und Kristallmodelle
werden getrennt von Hand gepflegt. Datenstand und Änderungen vor einer
Veröffentlichung prüfen.
