# Systematik der Minerale für Crystal journey

Der lokale Auszug vom 25. Dezember 2026 ordnet 5.245 der 6.787 Einträge in
[minerals.json](../src/minerals.json) mindestens eine Kennung zu. Die App
liest [classifications.json](../src/classifications.json) ohne Netzverbindung.
Die Zuordnung erfolgt über die Wikidata-Kennung des Katalogeintrags.

| Feld         | Inhalt                                                | Anzahl | Beispiel      |
| ------------ | ----------------------------------------------------- | -----: | ------------- |
| `lapis`      | Lapis-Systematik mit laufender Mineralnummer          |  1.790 | `II/D.17-030` |
| `lapisGroup` | Nur die Lapis-Gruppe, falls die Mineralnummer fehlt   |  3.315 | `VII/B.11`    |
| `strunz`     | Nickel-Strunz, 9. Auflage mit Aktualisierung von 2009 |  4.487 | `2.EB.05a`    |
| `dana`       | Dana, 8. Auflage mit Online-Ergänzungen               |  3.752 | `02.12.01.01` |

## Quellen und Lizenz

Die strukturierten Daten von [Wikidata](https://www.wikidata.org/wiki/Wikidata:Licensing)
stehen unter [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/deed.de).
Abgefragt werden [Nickel-Strunz P712](https://www.wikidata.org/wiki/Property:P712),
[Dana P714](https://www.wikidata.org/wiki/Property:P714) und die Zuordnung zur
[Klasse der Mineralarten Q12089225](https://www.wikidata.org/wiki/Q12089225)
über P31. Strunz 8 und Lapis sind verschiedene Nummernsysteme.

Der kombinierte Datenauszug wird unter
[CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/deed.de) bereitgestellt.
Er enthält gekürzte, zugeordnete und vereinheitlichte Kennungen aus Beiträgen
der Autorinnen und Autoren der deutschsprachigen Wikipedia. Verwendet werden
die drei Felder `Kurzform_Lapis`, `Kurzform_Strunz_9` und `Kurzform_Dana`
der [Infobox Mineral](https://de.wikipedia.org/wiki/Vorlage:Infobox_Mineral),
ausdrücklich als Lapis bezeichnete Nummern in Elementartikeln sowie die
folgenden Verzeichnisse.

- [Lapis-Systematik nach Stefan Weiß, Stand 2018](https://de.wikipedia.org/w/index.php?oldid=272649538)
  mit [Versionsgeschichte](https://de.wikipedia.org/w/index.php?title=Lapis-Systematik&action=history)
- [Strunz, 9. Auflage](https://de.wikipedia.org/w/index.php?oldid=273002277)
  mit [Versionsgeschichte](<https://de.wikipedia.org/w/index.php?title=Systematik_der_Minerale_nach_Strunz_(9._Auflage)&action=history>)
- [Dana](https://de.wikipedia.org/w/index.php?oldid=273000427)
  mit [Versionsgeschichte](https://de.wikipedia.org/w/index.php?title=Systematik_der_Minerale_nach_Dana&action=history)

[classifications.revisions.json](classifications.revisions.json) enthält unter
`lists` die Versionen der drei Listen und unter `articles` die verwendete
Artikelversion je Wikidata-Kennung. Die URL
`https://de.wikipedia.org/w/index.php?oldid=NUMMER` führt zum jeweiligen Stand
mit der Versionsgeschichte für den Autorennachweis. Beispiele sind
[Pyrit](https://de.wikipedia.org/wiki/Pyrit),
[Silber](https://de.wikipedia.org/wiki/Silber),
[Kupfer](https://de.wikipedia.org/wiki/Kupfer) und
[Gold](https://de.wikipedia.org/wiki/Gold). Artikeltexte und Abbildungen
werden nicht mitgeliefert.

## Mineralienklassen in den Kenndaten

Die [zweisprachige Zuordnung](../src/mineralClass.ts) arbeitet offline mit
der jeweils angezeigten Kennung. Sie ergänzt nur die gewählten Systeme in
den Kenndaten. Editor und Etiketten behalten die ursprünglichen Zeichenfolgen.
Die Auswahl `mineralClass` gehört zu den lokalen `prefs.factFields`.

- Bei **Lapis** bestimmt die römische Zahl vor dem Schrägstrich die Klasse
  I bis IX. Auch die Gruppe `VII/B.11` reicht zur Zuordnung aus.
- Bei **Strunz 9** gilt die Zahl vor dem ersten Punkt (1 bis 10). Die
  Kurzbezeichnungen folgen wie bei Lapis den Klassenüberschriften der oben
  verlinkten Verzeichnisse. So umfasst Lapis V auch Borate, die bei Strunz 9
  eine eigene Klasse 6 bilden.
- Bei **Dana 8** bezeichnet der erste Block die Abteilung. Die Kurzbezeichnungen
  folgen den chemischen Familien und bei Silikaten dem Strukturtyp in
  [WebMineral, New Dana Classification](https://webmineral.com/danaclass.shtml)
  nach _Dana’s New Mineralogy_ (8. Auflage, 1997). Maßgeblich sind die
  nummerierten Abteilungen 01 bis 78. So gehören 16a und 16b zu den Carbonaten,
  21 bis 23 zu den Iodaten, 47 zu den Vanadium-Oxysalzen und 48 bis 49 zu den
  Molybdaten und Wolframaten. Die Gerüstsilikate umfassen 75 bis 77, während
  78 die unklassifizierten Silikate enthält. [Quarz](https://webmineral.com/data/Quartz.shtml)
  gehört mit `75.01.03.01` zu den Gerüstsilikaten und mit `4.DA.05` bei Strunz
  zu den Oxiden.

Eine eigene Angabe ersetzt die Katalogkennung, auch wenn sie sich keiner
Klasse zuordnen lässt. Die App prüft das Format der gesamten Angabe und den
Klassenbereich. Sie prüft nicht, ob die einzelne Mineralnummer vergeben ist.
Freitext, mehrere Kennungen und unbekannte Klassen bleiben ohne Zusatz.
Nach dem Zurücksetzen folgt die Anzeige wieder dem Katalog.

## Zuordnung und Grenzen

- Infoboxen werden über `pageprops.wikibase_item` zugeordnet. Bei Verzeichnissen
  gelten nur direkte Links auf eindeutige deutsche Namen im Katalog, die bei
  Wikidata als Mineralarten geführt werden. Verweise in Klammerzusätzen werden
  übersprungen. Die Zusätze „(Mineral)“ und „(Element)“ des Artikeltitels werden
  entfernt. Bei gediegenen Elementen wird der Elementname zugeordnet, bei
  „Tellurisches Eisen“ das Stichwort „Eisen“.
- Die Schreibweise bleibt als Text mit Untergruppenbuchstaben erhalten.
  Bei Dana werden die vier Zahlenblöcke zweistellig dargestellt. Die laufende
  Mineralnummer der Lapis-Systematik hat drei Stellen, etwa `040` bei Gold
  für die im Artikel zweistellig angegebene `40`.
- Mehrere voneinander abweichende vollständige Codes für dieselbe Kennung
  und dasselbe System werden ausgelassen. Auch Bereiche, unvollständige
  Nummern und Platzhalter werden verworfen. Ein Mineral ohne eigene
  Nummer erhält keine aus der Reihenfolge oder aus einer anderen Art
  abgeleitete Kennung. Angaben zu Gruppen und Varietäten können daher fehlen.
- Die Werte sind eine Nachschlagehilfe. Die genannten Quellen sind
  unterschiedlich aktuell. Für neu beschriebene Mineralarten können
  einzelne oder alle Systeme fehlen.

## Abzug erneuern

Nach der Installation der Projektabhängigkeiten im Verzeichnis `app`
mit Node.js ausführen.

```sh
node scripts/classifications.mjs /tmp/mdb-codes
node --experimental-strip-types --test tests/classifications.test.mjs tests/mineral-class.test.mjs
```

Der optionale Ordner speichert die öffentlichen Antworten im JSON-Format.
Bereits vorhandene Dateien werden wiederverwendet. Für einen frischen Abzug
einen leeren Ordner angeben oder das Argument weglassen.
`wiki.json` und `species.json` stammen vom Wikidata Query Service.
`lists.json` und `native.json` enthalten die drei Verzeichnisse und die
Elementartikel. Die MediaWiki-API liefert zu jedem Treffer der Vorlage
„Infobox Mineral“ den Abschnitt 0. Die Dateien `pages-0.json`, `pages-1.json`
und folgende enthalten je bis zu 50 Artikel unter `query.pages`. Je Artikel
stehen Titel, `pageprops.wikibase_item`, `revisions[0].revid` sowie der
Wikitext unter `revisions[0].slots.main.content` zur Verfügung.
Die letzte Datei hat kein `continue`-Feld.

Das Skript ruft die Antworten nacheinander mit Wartepausen ab und prüft
Mindestzahlen vor dem Schreiben. Es liest keine Sammlungsdateien.
Nach dem Lauf die Änderungen, die Beispielwerte, das Erstellungsdatum,
die Versionslinks und die Abdeckung prüfen. Die Rohantworten gehören
nicht ins Repository.
