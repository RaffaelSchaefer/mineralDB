# Domänenrecherche: Mineraliensammlung (Stand 14.12.2026)

Kennzeichnung: **(unverifiziert)** = nur aus Suchmaschinen-Zusammenfassung, Forum oder eigener Hochrechnung, Primärquelle nicht gelesen. Im Quellenverzeichnis sind nicht im Original gelesene Seiten mit „(nur Suchtreffer)“ bzw. „(nicht abrufbar)“ markiert. Keine Rechtsberatung.

## Kernergebnisse

1. Die stärkste Klage über bestehende Software ist nicht ein fehlendes Feature. Es sind aufgegebene Programme, Datenverlust und fehlender Export. Offener Export (CSV, ZIP) und ein lesbares Bibliotheksformat sind daher Pflicht.
2. Der Fundort muss eine Hierarchie sein (Land > Bundesland > Kreis > Gemeinde > Grube/Fundstelle). Daneben gehört der wörtliche Etikettentext ins Feld. Ein Fundort nur als Freitext ist laut EarthWonders der häufigste Modellfehler.
3. Größenklassen (Thumbnail, Miniatur, Cabinet) sind nicht genormt. Deshalb Maße in mm speichern und die Klasse berechnen.
4. Bündelbar sind: Wikidata (CC0), GeoNames (CC BY 4.0), OSM/Protomaps-Kacheln (ODbL, Namensnennung). Mindat und Mineralienatlas eignen sich nur für Link-out oder privaten Abruf, nicht zum Mitliefern.
5. Offline-Karte: Protomaps-PMTiles-Auszug. Ungarn braucht 502 MB bei z0–15 und 76 MB bei z12. Für Deutschland bis z12/13 sind einige hundert MB zu erwarten (unverifiziert). Die genaue Größe zeigt `pmtiles extract --dry-run`.
6. tile.openstreetmap.org verbietet Prefetch und Offline-Nutzung. Online ist die Nutzung erlaubt, mit eigenem User-Agent, Cache und Namensnennung.
7. Geologie-Overlays (BGR GÜK250/200, EGDI 1:1M) gibt es als WMS. Die Lizenz gilt je Dienst bzw. je Land und muss einzeln geprüft werden. Das Overlay nur online anbieten.
8. Backup per `VACUUM INTO` oder Online-Backup-API, nie per Dateikopie während einer Transaktion. Die Live-DB gehört nicht in OneDrive, iCloud oder Dropbox, Backups dagegen schon.
9. Bilddateien bekommen von der App erzeugte ASCII-Namen und relative Pfade mit `/`. Originalnamen werden NFC-normalisiert in der DB gespeichert.
10. Das Feature mit dem höchsten Wert ist der Excel/CSV-Import mit Spaltenzuordnung, da der Altbestand unbekannt ist. Danach folgen die Fundstellenkarte und der Etikettendruck.

## 1. Bestehende Software

| Werkzeug | Plattform | Preis | Kernfunktionen / Felder | Export | Lob / Kritik |
|---|---|---|---|---|---|
| Mindat „My catalogue“ | Web | kostenlos mit Konto | Katalognummer, Fundort (Mindat-Fundort), Art, Größe, Fotos, minID | CSV-Export nicht belegt (unverifiziert) | Kritik im Forum: zu wenige Felder (Notizen, Analysen, Herkunft), keine Qualitätsbewertung (unverifiziert, Forumsbeiträge 2008–2024) |
| Geolitho-Sammlungsverwaltung (Mineralienatlas) | Web | nicht gefunden | mehrere Sammlungen, >400.000 Mineraleinträge, Fundstellen aus dem Atlas, Bilder/Dokumente, QR-Etiketten, Aufbewahrungsort Schrank/Schublade, PDF-Teilen (unverifiziert, Featureseite war nicht abrufbar) | unbekannt | deutschsprachig, nah am Mineralienatlas |
| nmCollector / NM Collector CP | Windows, Mac, Linux, Android, iOS | 24,95 $/Jahr oder 99 $ einmalig, 30 Tage Test | generisch, 30 Vorlagen, Daten lokal, kein Konto, mehrere Sammlungen | unbekannt | flexibel, aber nicht mineralspezifisch |
| Recollector | Windows, Mac; Mobil-Viewer für iOS/Android | 49 $ | generisch mit Vorlagen, Bilder je Datensatz, eigene Berichte | Import und Export von Tabellen | ausgereift, große Nutzerbasis, neue Version etwa alle 18 Monate |
| Trilobase | nur Windows | 16 $ (oder Tausch gegen ein Stück), Test bis 100 Datensätze | Fossilien, Minerale, Artefakte; >3000 IMA-Namen, Mindat-Link, Fundstellen mit Typ und Koordinaten, Lagerort, Sternebewertung, bis 99 Bilder, Maßstabsbalken im Bild | unbekannt | Hobbyprojekt eines Entwicklers, kein Mac |
| Collector – Minerals | nur Mac (App Store) | 8 $ | Galerie- und Listenansicht, mehrere „Showcases“ | Import und Export (Format unbekannt) | wenig Informationen, kein Test |
| eMineralogy, MineralDex, MineralTracker | Desktop | nicht geprüft | laut EarthWonders: mineralspezifische Felder, Nummerierung, Berichte, meist Etikettendruck | – | nur genannt, nicht geprüft. Kritik: veraltete Oberfläche, an einen Rechner gebunden, schwache Bildverwaltung |
| MinCollection | Windows | kostenlos, portabel | einfaches Inventar mit Fotos | CSV, XML, XLS; Import CSV/XLS (unverifiziert) | sehr einfach |
| GS-Mineralienverwaltung | Windows | ca. 22–25 € (unverifiziert) | Fotoerfassung | unbekannt | im Mineralienatlas-Forum genannt |
| Tap Forms 5 / Pro | Mac, iOS | 49,99 $ bzw. Abo 49,99 $/Jahr (unverifiziert) | generische Formular-DB, keine Mineralvorlage gefunden | CSV (unverifiziert) | kein Windows |
| Collectors Panel | Web (EU-Server) | Freemium (unverifiziert) | Fotos, Fundorte, virtuelle Schränke, PDF-Etiketten | unbekannt | Cloud |
| EarthWonders | Web/Mobil | kostenlos | Fundorthierarchie, Provenienzkette, öffentliche Galerie, Markt | unbekannt | Quelle ist der Vergleichsartikel des Anbieters selbst, also nicht neutral |
| Specify 6 | Windows, Mac, Linux (Java) | kostenlos, Open Source | Museumssystem (unverifiziert) | unbekannt | für einen Hobbysammler vermutlich zu schwer |
| Excel, Airtable, Notion | alle | variabel | frei definierbar | CSV/XLSX | laut EarthWonders bis etwa 50–100 Stücke gut. Danach fehlen Bilder pro Zeile, Provenienz und Fundorthierarchie |
| Access, FileMaker, Knack | Access nur Windows | nicht geprüft | Baukasten; die Michigan Mineralogical Society bietet ein Access-Starterkit eines Mitglieds an | – | man baut alles selbst |
| Collectorz | – | nicht geprüft | – | – | – |
| „MinDB“ / „GeoDB“ | – | kein Produkt dieses Namens gefunden | – | – | – |

Preise laut Seite der Michigan Mineralogical Society. Das Datum der Seite ist unklar, die Preise können veraltet sein.

**Was Sammler wünschen** (Michigan Mineralogical Society, EarthWonders): Etikettendruck, GPS/Fundort, Sortieren nach Fundort und Art, Wunschliste, Galerie, eigene Felder, Import aus Tabellen.

**Was sie stört:** Programme verschwinden mit 64-Bit-Umstieg oder Rentenalter des Entwicklers. Datenbanken werden langsam oder korrupt. Ein Update löschte in einem Fall Sammlungsdaten (Mindat-Forum, unverifiziert). Cloud-Lösungen bergen Datenschutzrisiken.

## 2. Datenmodell eines Sammlungsstücks

Museen trennen die Katalognummer (Präfix, Nummer, Suffix, Teilnummer, Fremdnummern) von der Bestimmung und vom Fundereignis. Ein Stück kann mehreren Sammlungen zugeordnet sein (Smithsonian NMNH Mineral Sciences Guidelines, unverifiziert). Die Nummer ist das Bindeglied zwischen Objekt und Datensatz (NPS/AMNH-Handbücher, unverifiziert). Ein Beitrag im Mindat-Forum weist darauf hin: Geht das Etikett verloren, ist der Fundort verloren, die Art dagegen lässt sich neu bestimmen (unverifiziert). Deshalb ist der Fundort das kritischste Feld.

**Essenziell:** Inventarnummer, mindestens eine Mineralart, Fundort (Hierarchie und Originaltext), Erwerbsart und -datum, Lagerort, Status, Fotos.

**Optional, aber verbreitet:** Begleitminerale, Varietät, Koordinaten, Maße und Gewicht, Preis, Quelle, Vorbesitzer, alte Etiketten, Fluoreszenz, Qualität und Wert.

**Artbezogene Stammdaten statt Felder am Stück:** Kristallsystem, Formel, Strunz/Dana und IMA-Status. Sie gehören in eine eigene Tabelle der Mineralarten.

**Größenklassen** haben keinen Standard (alle Werte unverifiziert, aus Suchtreffern):

| Klasse | McDougall | Albion Fire and Ice | Mineral Mike |
|---|---|---|---|
| Micromount | – | 1–15 mm | – |
| Thumbnail | ≤ 31 mm (AFMS: 25 mm, Tucson: 25,4 mm) | 10–30 mm | ≤ 37 mm |
| Miniatur | ≤ 50 mm | – | 38–64 mm |
| Small Cabinet | ≤ 100 mm | 30–60 mm | 65–102 mm |
| Cabinet | > 100 mm | 60–100 mm | – |
| Large Cabinet | – | > 100 mm | 103–152 mm (darüber: Extra Large) |

Empfehlung: Länge × Breite × Höhe in mm speichern und die Klasse über konfigurierbare Grenzen berechnen. Voreinstellung: 25/50/100 mm. Datumsfelder müssen Teilangaben erlauben (nur Jahr, nur „1970er“), weil alte Etiketten selten genau datiert sind.

## 3. Referenzdaten und Lizenzen

| Quelle | Zugang | Lizenz / Bedingungen | Urteil für private App |
|---|---|---|---|
| Wikidata | Dump, SPARQL | CC0 | **mitliefern** erlaubt. Mineral-Items mit Mindat-ID und Strunz-Klasse vorhanden (unverifiziert) |
| IMA Master List (CNMNC, PDF) | PDF, Stand 2026-07 | CC BY-SA 3.0 (unverifiziert) | **mitliefern mit Namensnennung** wahrscheinlich zulässig |
| RRUFF IMA-Datenbank | Webexport „EXPORT DATA“, Bot-Schutz | „solely for personal educational purposes“ (unverifiziert). Ein Aufsatz in American Mineralogist (2025) sagt, die Liste sei nicht herunterladbar | **unklar**, nicht mitliefern ohne Rückfrage |
| Mindat API | Token aus dem Profil. Laut einer Quelle reicht jedes Konto, laut anderer braucht es den Status „data contributor“ (unverifiziert) | Standardlimit 1000 Anfragen/Stunde laut GMD-Artikel 2025 (unverifiziert). Daten laut OpenMindat-README „not yet licensed for redistribution, private non-commercial“, genannt wird CC BY-NC-SA 4.0 (unverifiziert). Mindat-Seiten selbst hinter Cloudflare, nicht abrufbar | **privater Abruf und Cache** für die eigene Sammlung vertretbar, **nicht mitliefern**. Link-out immer möglich |
| Mineralienatlas | keine API gefunden | „© Geolitho Stiftung gGmbH und weitere Autoren“ | **nur Link-out** |
| GeoNames | Dump `download.geonames.org/export/dump/` | CC BY 4.0 | **mitliefern mit Namensnennung** |
| OSM / Protomaps | PMTiles | ODbL, „Produced Work“, Namensnennung | **mitliefern mit Namensnennung** |

Solange die App nicht weitergegeben wird, betrifft „Mitliefern“ nur das eigene Gerät. Die Tabelle gilt für den Fall einer späteren Veröffentlichung.

## 4. Karten

**Online-Kacheln.** tile.openstreetmap.org ist erlaubt für interaktives Betrachten. Pflicht sind ein eindeutiger User-Agent (App-Name, kein Bibliotheks-Standard), sichtbare Namensnennung und ein Cache gemäß HTTP-Headern oder mindestens 7 Tage. Verboten sind Bulk-Download, „Gebiet offline speichern“ und no-cache-Header. Die URL soll umstellbar sein, ohne Software-Update. MapTiler Free kostet 0 $, ist für private oder nicht-kommerzielle Nutzung gedacht, erlaubt 5.000 Sessions und 100.000 API-Anfragen pro Monat und verlangt das Logo. Flex kostet 30 $/Monat.

**Offline-Kacheln.** Der Protomaps-Planet umfasst rund 120 GB (z0–15). Mit `pmtiles extract --region=… --maxzoom=…` lässt sich ein Auszug schneiden. Jede Zoomstufe verdoppelt die Größe ungefähr, und `--dry-run` zeigt die Größe vorab. Gemessen: Ungarn 502 MB (z0–15) bzw. 76 MB (z12). Deutschland ist flächenmäßig rund 3,8-mal so groß wie Ungarn, aber dichter bebaut. Eine reine Flächen-Hochrechnung ergibt als Untergrenze etwa 0,3 GB bei z12 und 2 GB bei z15. Eine Community-Angabe ohne nachvollziehbare Quelle nennt 2,6 GB bei z14 und 5,3 GB bei z15. Realistisch sind also 2–5 GB bei z15 (unverifiziert). Empfehlung: Deutschland/Mitteleuropa bis z12–13 plus Welt bis etwa z6 offline, Details online.

**Geologie-Overlays.** Der GÜK250-Dienst der BGR ist erreichbar und nennt „(C) BGR: 2026“ (gelesen). Dass GÜK250 und GÜK200 auch als WMS angeboten werden, ist unverifiziert. Laut Metadaten gelten für GÜK200 die „Nutzungsbestimmungen für die Bereitstellung von Geodaten des Bundes“, nicht die dl-de-Lizenz (unverifiziert). Die BGR-AGB waren nicht abrufbar. Für EGDI/OneGeology-Europe 1:1M liegen die Rechte beim jeweiligen nationalen Dienst. Beispiele: Irland nutzt CC BY 4.0, BGS erlaubt nur private, nicht-kommerzielle Nutzung, BRGM verlangt eine eigene Lizenz (alles unverifiziert). Die Landesämter (z. B. LfU Bayern) wurden nicht geprüft. Fazit: WMS als optionales Online-Overlay mit Quellenangabe, nicht offline cachen.

**Geokodierung.** Für den öffentlichen Nominatim-Server gilt die [Nominatim Usage Policy](https://operations.osmfoundation.org/policies/nominatim/). Höchstens 1 Anfrage pro Sekunde, und nur auf ausdrückliche Nutzeraktion. Keine Autovervollständigung, keine systematischen oder periodischen Abfragen. Eindeutiger User-Agent und Namensnennung sind Pflicht. Ergebnisse sind lokal zu cachen, der Endpunkt muss ohne Update umstellbar sein, und die Daten stehen unter ODbL. Offline-Alternative: den GeoNames-Dump für DE bzw. AT und CH in eine SQLite-FTS-Tabelle laden. Gemeinden findet man darüber, viele Gruben aber nicht. Für Gruben deshalb die Koordinate per Klick in der Karte setzen.

## 5. Feature-Ideen

| Idee | Nutzen | Aufwand |
|---|---|---|
| Excel/CSV-Import mit Spaltenzuordnung und Vorschau | sehr hoch (Altbestand) | M–L |
| Fundstellenkarte mit Clustering und Filtern (Art, Land, Erwerbsjahr) | hoch | M (Clustering in MapLibre eingebaut) |
| Etikettendruck (Stück- und Kastenetikett, QR mit Inventarnummer) | hoch | M |
| Mindat-Link-out (Art und Fundort) | hoch | S |
| Statistiken (Land, Art, Strunz-Klasse, Größenklasse) | mittel | S |
| Zeitleiste der Erwerbungen | mittel | S |
| Fluoreszenz-Fototoggle (Fototyp Tageslicht/LW/SW) | mittel | S |
| Wunschliste von Arten (Abgleich mit IMA-Liste) | mittel | S |
| PDF-Katalog | mittel | M |
| Versicherungs- und Wertbericht (PDF mit Fotos, Summe) | mittel | S–M |
| Dublettenerkennung (Art, Fundort und Maße; später Bild-Hash) | gering bis mittel | S, mit Bild-Hash M |
| Fotovergleich (nebeneinander oder Schieberegler) | gering | S |

## 6. Backup und Dateien

**Bibliotheksordner.** Ein Ordner enthält `sammlung.sqlite`, `bilder/`, `dokumente/` und `backups/`. Damit ist der Ordner vollständig und umziehbar.

**Sicher kopieren.** Laut SQLite können Hintergrund-Backups während einer Transaktion eine korrupte Kopie erzeugen. Sicher sind `VACUUM INTO`, die Online-Backup-API und `sqlite3_rsync`. `VACUUM INTO` erzeugt einen konsistenten, minimalen Snapshot, entfernt gelöschte Inhalte und verlangt eine nicht existierende Zieldatei. Die Backup-API arbeitet inkrementell und braucht weniger CPU. Existiert ein Journal, kann das Kopieren der Datenbankdatei ohne dieses Journal zu Korruption führen.

**ZIP-Export.** Erst Snapshot per `VACUUM INTO` in eine Temp-Datei, dann Snapshot, Bilder und ein Manifest (App- und Schema-Version) zippen.

**Cloud-Ordner.** SQLite warnt vor Dateisystemen mit fehlerhaftem Locking. Sync-Clients kennen die SQLite-Sperren nicht und können die DB-Datei und die `-wal`-Datei getrennt übertragen. Belege dafür sind Foren wie Zotero, Xojo und RootsMagic (unverifiziert). Regel: Die Live-DB liegt lokal, ZIP- und Snapshot-Backups dürfen in OneDrive oder iCloud liegen.

**Pfade.** Pfade relativ zum Bibliotheksordner und immer mit `/` speichern. Die App vergibt die Dateinamen selbst, in ASCII (z. B. `MS-0123_01.jpg` oder UUID). Der Originalname steht NFC-normalisiert in der DB. Die Unicode-Normalisierungsform von Umlauten kann sich zwischen macOS und Windows unterscheiden (eclecticlight, Stand 2017–2021, unverifiziert). Deshalb vor dem Vergleich normalisieren. Groß- und Kleinschreibung exakt behandeln, Endungen klein schreiben. Die unter Windows reservierten Zeichen und Namen vermeiden (Microsoft-Doku, hier nicht abgerufen).

## Vorgeschlagene Feldliste

**Stück**

| Feld | Typ | Essenziell / optional | Hinweis |
|---|---|---|---|
| id | INTEGER PK | essenziell | intern, nie angezeigt |
| inventarnummer | TEXT UNIQUE | essenziell | frei formatierbar, z. B. „MS-0123“ |
| fremdnummern | TEXT | optional | Händler- oder Vorbesitzernummern |
| arten (n:m) | FK → mineralart, mit Rolle und Reihenfolge | essenziell | Rolle: Haupt- oder Begleitmineral |
| varietaet | TEXT | optional | z. B. Amethyst |
| bestimmung | TEXT (Enum) | optional | visuell / Händlerangabe / analysiert |
| fundort_id | FK → fundort | essenziell | Hierarchie |
| fundort_etikett | TEXT | essenziell | wörtlicher Text vom Originaletikett |
| fundstelle_detail | TEXT | optional | Sohle, Halde, Stoß |
| lat, lon | REAL | optional | WGS84, wenn genauer als der Fundort |
| koord_genauigkeit | TEXT (Enum) | optional | exakt / Ort / geschätzt |
| funddatum | TEXT (ISO, teilweise) | optional | „1987“, „1987-06“ |
| finder | TEXT | optional | Eigenfund: eigener Name |
| laenge_mm, breite_mm, hoehe_mm | REAL | essenziell (mind. größtes Maß) | Größenklasse daraus berechnet |
| groessenklasse_manuell | TEXT | optional | überschreibt Berechnung |
| gewicht_g | REAL | optional | |
| erwerbsart | TEXT (Enum) | essenziell | Eigenfund / Kauf / Tausch / Geschenk / Erbe |
| erwerbsdatum | TEXT (ISO, teilweise) | essenziell | |
| quelle | TEXT | optional | Händler, Börse |
| preis, waehrung | INTEGER (Cent), TEXT | optional | |
| vorbesitzer (n:m) | FK → person, mit Zeitraum | optional | Provenienzkette |
| lagerort_id | FK → lagerort | essenziell | Schrank > Schublade > Box |
| fluoreszenz_lw, _mw, _sw | TEXT | optional | Farbe und Stärke |
| qualitaet | INTEGER 1–5 | optional | |
| schaetzwert, wert_datum | INTEGER, TEXT | optional | für Versicherungsbericht |
| status | TEXT (Enum) | essenziell | in Sammlung / verkauft / getauscht / verschenkt |
| notizen | TEXT | optional | |
| mindat_url, atlas_url | TEXT | optional | Link-out |
| erstellt, geaendert | TEXT (ISO) | essenziell | automatisch |

**Medien**

| Feld | Typ | Essenziell / optional | Hinweis |
|---|---|---|---|
| stueck_id | FK | essenziell | |
| pfad | TEXT | essenziell | relativ, `/`, ASCII |
| originalname | TEXT | optional | NFC |
| typ | TEXT (Enum) | essenziell | Übersicht / Detail / UV-LW / UV-SW / Etikett / Dokument |
| reihenfolge, hauptbild | INTEGER, BOOL | essenziell | |

**Mineralart (Stammdaten)**

| Feld | Typ | Essenziell / optional | Hinweis |
|---|---|---|---|
| name_de, name_ima | TEXT | essenziell | |
| formel | TEXT | optional | aus IMA-Liste oder Wikidata |
| ima_status | TEXT | optional | |
| strunz, dana | TEXT | optional | |
| kristallsystem | TEXT | optional | |
| mindat_id, wikidata_id | INTEGER, TEXT | optional | |
| eigene_art | BOOL | essenziell | für Varietäten und Gesteine |

**Fundort**

| Feld | Typ | Essenziell / optional | Hinweis |
|---|---|---|---|
| parent_id | FK → fundort | essenziell | Baum |
| name | TEXT | essenziell | |
| ebene | TEXT (Enum) | essenziell | Land / Bundesland / Kreis / Gemeinde / Grube / Fundstelle |
| lat, lon | REAL | optional | |
| mindat_loc_id | INTEGER | optional | |

## Quellen

Software und Datenmodell:
- Michigan Mineralogical Society, Collection Software: https://www.michmin.org/collection-software
- EarthWonders, Software-Vergleich 2026 (Anbieterartikel): https://earthwonders.com/blog/the-best-software-for-cataloging-a-mineral-collection-in-2026
- Mindat-Forum zum Katalog: https://www.mindat.org/mesg-403306.html, https://www.mindat.org/mesg-60-414845.html (Cloudflare, nur via Suche)
- Geolitho-Featureliste: https://www.mineralienatlas.de/collection/doku/doku.php/en:feature_set (nicht abrufbar, leitete auf Startseite)
- Mineralienatlas (Copyright-Fußzeile): https://www.mineralienatlas.de/
- MinCollection: https://www.softpedia.com/get/Others/Miscellaneous/MinCollection.shtml (nur Suchtreffer)
- GS-Mineralienverwaltung: https://www.heise.de/download/product/gs-sammlungsverwaltung-68312 (nur Suchtreffer)
- Tap Forms Preise: https://www.tapforms.com/pricing/ (nur Suchtreffer)
- Collectors Panel: https://alternativeto.net/software/collectors-panel/about/ (nur Suchtreffer)
- Specify 6: https://www.specifysoftware.org/?p=125 (nur Suchtreffer)
- Smithsonian NMNH Mineral Sciences Data Guidelines: https://mineral-sciences-data-guidelines.readthedocs.io/en/latest/modules/ecatalogue/catalog.html (nur Suchtreffer)
- Mindat-Forum zu Etiketten und Fundortverlust: https://www.mindat.org/mesg-470546.html (nur Suchtreffer)
- NPS Museum Handbook, Marking: https://www.nps.gov/subjects/museums/upload/MHII_AppJ_Marking.pdf (nur Suchtreffer)
- Größenklassen: https://www.mcdougallminerals.com/?p=33, https://albionfireandice.co.uk/size-class/thumbnail-minerals, https://mineralmike.com/pages/mineral-size-information, Tucson-Regel: https://www.mineral-forum.com/message-board/viewtopic.php?p=80886 (nur Suchtreffer)

Referenzdaten:
- RRUFF IMA-Liste: https://rruff.info/ima/, https://rruff.info/about/about_IMA_list.php (Bot-Schutz, nicht abrufbar)
- IMA Master List 2026-07: https://cnmnc.units.it/files/editor/IMA_Master_List_%282026-07%29.pdf (nur Suchtreffer)
- Mindat als Open-Data-Quelle (Am. Mineral. 2025): https://msaweb.org/MSA/AmMin/TOC/2025/open_access/AM110P0833.pdf (nur Suchtreffer)
- OpenMindat R-Paket (GMD 2025, Ratenlimit): https://gmd.copernicus.org/articles/18/4455/2025/ (nur Suchtreffer)
- OpenMindat Python (Lizenzhinweis): https://github.com/ChuBL/OpenMindat (nur Suchtreffer)
- Mindat Copyright/Terms: https://www.mindat.org/copyrights.php, https://www.mindat.org/terms.php (Cloudflare, nicht abrufbar)
- Mindat API und Schlüssel-Anleitung: https://api.mindat.org/, https://www.mindat.org/a/how_to_get_my_mindat_api_key (nicht abrufbar)
- Wikidata Licensing: https://www.wikidata.org/wiki/Wikidata:Licensing
- GeoNames: https://download.geonames.org/export/dump/readme.txt, https://www.geonames.org/export/

Karten:
- OSM Tile Usage Policy: https://operations.osmfoundation.org/policies/tiles/
- Nominatim Usage Policy: https://operations.osmfoundation.org/policies/nominatim/
- MapTiler Preise: https://www.maptiler.com/cloud/pricing/
- Protomaps Downloads: https://docs.protomaps.com/basemaps/downloads
- Ungarn-Auszug (Größen): https://dev.to/aikahub/a-whole-country-offline-in-one-file-cutting-hungary-out-of-the-protomaps-planet-with-pmtiles-jal
- Deutschland-Auszug (Befehl, ohne Größe): https://www.innobu.com/karte-daten/v/2026-11-30/grundkarte-auszug.txt
- BGR GÜK250 WMS: https://services.bgr.de/arcgis/rest/services/inspire_ge/guek250/MapServer, https://www.bgr.bund.de/EN/Themen/Geodatenmanagement/Webdienste/webdienste_node_en.html (nur Suchtreffer)
- BGR AGB: https://www.bgr.bund.de/agb (nicht abrufbar)
- BGR GÜK200 Metadaten: https://egdi.geology.cz/record/basic/C1DE9507-F568-4667-8E2D-F19C4152F64A (nur Suchtreffer)
- OneGeology-Europe 1:1M (Lizenzbeispiel): https://egdi.geology.cz/record/basic/4c15d72f-d6e4-48df-ab83-06c40a01080d?dlang=ger (nur Suchtreffer)
- EGDI: https://www.europe-geology.eu/

Backup und Dateien:
- SQLite How To Corrupt: https://www.sqlite.org/howtocorrupt.html
- SQLite VACUUM INTO: https://www.sqlite.org/lang_vacuum.html
- SQLite Backup API: https://www.sqlite.org/backup.html
- RootsMagic-Forum zu WAL-Dateien: https://sqlitetoolsforrootsmagic.com/forum/topic/rmv11-any-idea-what-the-new-temporay-files-are-for/ (nur Suchtreffer)
- Zotero zu Datenbank in Dropbox: https://forums.zotero.org/discussion/comment/244652 (nur Suchtreffer)
- Xojo zu SQLite in iCloud/Dropbox: https://forum.xojo.com/t/sqlite-files-on-icloud-or-dropbox/87972 (nur Suchtreffer)
- APFS und Unicode-Normalisierung: https://eclecticlight.co/2021/05/08/explainer-unicode-normalization-and-apfs/ (nur Suchtreffer)
