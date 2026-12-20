# Suchmaske für Crystal journey

Funktionsplan für Sammlung und Fotos · 20.12.2026

**Ein Plus nimmt weitere Treffer auf. Ein Minus schließt Treffer aus.** Bei `+ Silber + Gold - Quarz` bleiben alle Stufen, die Silber oder Gold enthalten, solange Quarz bei ihnen nicht vorkommt. Jede Stufe erscheint höchstens einmal.

## So sieht die Bedienung aus

Die Suchzeile bekommt über der Trefferliste mehr Platz. Neben dem Eingabefeld steht **„Filter hinzufügen“**. Direkt darunter stehen nur die aktiven Bedingungen. Die Trefferzahl bleibt beim Bearbeiten sichtbar.

1. **„Silber“ eingeben.** Die Vorschläge zeigen „Volltext enthält Silber“ und „Mineral ist Silber“ getrennt. Bei jedem Vorschlag gibt es **+ Einschließen** und **− Ausschließen**. Ein frei eingegebener Begriff funktioniert auch ohne Vorschlag.
2. **„Gold“ hinzufügen.** Nach der Auswahl bleibt das Eingabefeld für den nächsten Wert bereit. In der Zeile „Einschließen · mindestens einer“ stehen jetzt **+ Silber** und **+ Gold**. Die Liste enthält beide Treffermengen.
3. **„Quarz“ ausschließen.** In der Zeile „Ausschließen“ erscheint **− Quarz**. Der Ausschluss gilt für alle eingeschlossenen Werte. Leere Zeilen entfallen.
4. **Anpassen.** Klick auf das Vorzeichen wechselt zwischen Plus und Minus. Klick auf den Text öffnet Feld und Wert zum Bearbeiten. × entfernt nur diesen Eintrag. „Alles zurücksetzen“ löscht Suchtext und Filter und belässt die aktuelle Ansicht.

Wer lieber tippt, kann die vollständige Eingabe `+ Silber + Gold - Quarz` einfügen. Enter übernimmt sie als dieselben einzeln bearbeitbaren Filter. Die Vorschau beim Tippen und das Ergebnis nach Enter müssen übereinstimmen. Ein einzelnes Vorzeichen öffnet die Auswahl für die jeweilige Aktion und lässt die letzten Treffer stehen.

## Was die Operatoren bedeuten

| Eingabe | Ergebnis |
|---|---|
| `Silber Gold` | Die bestehende Volltextsuche bleibt erhalten. Beide Wörter müssen vorkommen, auch in verschiedenen Feldern. |
| `+Silber +Gold` | Silber **oder** Gold oder beides. |
| `+Silber +Gold -Quarz -Kupfer` | Silber oder Gold, davon alle Stufen mit Quarz oder Kupfer entfernen. |
| `-Quarz` | Alle Stufen der aktuellen Ansicht außer den Quarz-Treffern. |
| `+ Silber - Rhein Main` | Silber einschließen, „Rhein Main“ als einen mehrteiligen Wert ausschließen. Zwei getrennte Ausschlüsse schreibt man `-Rhein -Main`. |
| `Harz +Silber +Gold` | „Harz“ muss vorkommen. Dazu muss mindestens einer der beiden Plus-Werte passen. |

Ein Vorzeichen beginnt am Anfang oder nach einem Leerzeichen. Das Leerzeichen danach ist optional. Der Wert reicht bis zum nächsten Vorzeichen oder bis zur Bestätigung. Mehrwortwerte werden als zusammenhängende Wortgruppe im selben Feld gesucht. Bindestriche innerhalb von Nummern wie `Hst-Ag-5` bleiben erhalten. Anführungszeichen schützen Werte mit eingebetteten Operatoren wie `"Hst-Ag-5 -1-1"`.

**Wiederholungen.** Derselbe Wert im selben Feld wird nur einmal übernommen. Bei einem Wechsel des Vorzeichens verschiebt sich der Eintrag. Kommt beides in einer eingefügten Zeile vor, gilt für diesen Wert das letzte Vorzeichen. Bei unterschiedlichen Werten hat jeder passende Ausschluss Vorrang, auch wenn eine andere Plus-Bedingung zutrifft.

## Schlagwörter und Feldfilter

- **Volltext** durchsucht weiter Nummer, Mineral, Paragenese, Fundort, Ausbildung und Erwerb inklusive Wortteilen. So findet „Silber“ auch „Quecksilber“.
- **Feldfilter** verwenden die Werte der Sammlung. „Mineral ist Silber“ findet nur diesen Mineralnamen. Mineral, Land, Erwerbsart und Fundort erhalten dieselben Plus- und Minusaktionen. Der über die Karte gewählte Fundort bleibt ein entfernbarer Filter mit eindeutiger ID.
- **Kombination.** Innerhalb jedes Felds erweitern Plus-Werte die Auswahl. Verschiedene Felder grenzen sie gemeinsam ein. Ein Beispiel ist „Mineral ist Silber oder Gold“ zusammen mit „Land ist Deutschland oder Schweiz“. Ein Minus bei „Erwerbsart Kauf“ entfernt daraus alle Käufe. Der Feldname steht am jeweiligen Filter. Ausschlüsse lassen unbekannte Werte stehen, außer „Ohne Angabe“ wird selbst ausgeschlossen.
- **Ohne Plus-Werte** startet die Suche mit allen Stufen der Ansicht, die den restlichen Bedingungen entsprechen. In „Fotos“ bleibt die Grundmenge auf Stufen mit verknüpftem Foto begrenzt.

## Probe mit dem aktuellen Import

Die folgenden Zahlen wurden mit dem vorhandenen Suchindex aus einem separaten Import der ODS-Tabelle 047 von 2026 ermittelt. Es gibt 55.671 Stufen.

| Schritt | Stufen | Erklärung |
|---|---:|---|
| `+ Silber` | 1.156 | Volltext in allen bisherigen Suchfeldern |
| `+ Silber + Gold` | 1.880 | 730 Gold-Treffer, davon sechs bereits bei Silber |
| `+ Silber + Gold - Quarz` | 1.759 | 121 dieser Stufen enthalten auch Quarz |
| Zum Vergleich `Silber Gold` | 6 | Beide Wörter müssen vorkommen |

Bei der Auswahl nach **exaktem Mineralnamen** haben 468 Stufen den Wert Silber und 318 den Wert Gold. Zusammen ergeben sie 786. Der Feldfilter **− Land Deutschland** entfernt 311 davon. Es bleiben **475** Stufen, einschließlich derer ohne Länderzuordnung.

## Umsetzung und Abnahme

1. **Suchlogik zuerst.** In [catalog.rs](../app/src-tauri/src/catalog.rs) die Anfrage in normalen Suchtext sowie ein- und ausgeschlossene Werte je Feld zerlegen. Für die Textsuche die vorhandene FTS5-Trigrammsuche und für kurze Werte `instr` verwenden. Kurze und lange Alternativen gemeinsam mit ODER auswerten. Auch reine Ausschlüsse ohne positive FTS-Anfrage unterstützen. Werte als Daten binden und FTS-Sonderzeichen maskieren. Nur positive Texttreffer beeinflussen die bestehende Feld- und Wortgewichtung. Ohne positive Textsuche gilt die natürliche Nummernsortierung, sofern keine Spalte gewählt wurde.
2. **Bedienung anbinden.** In [api.ts](../app/src/api.ts) und [Collection.tsx](../app/src/Collection.tsx) pro Filter Feld, Wert und Vorzeichen halten. Die Eingabe und das Auswahlmenü erzeugen dieselbe Struktur. Bestätigte Werte aus der Eingabe entfernen und nur einmal als Filter anzeigen. Mineral- und Fundortvorschläge aus den vorhandenen Metadaten nutzen. Bei Änderungen die bestehenden 125 ms Wartezeit für Texteingaben, das Zurücksetzen der Auswahl und die Reihenfolge für den CSV-Export beibehalten. Das bestehende Datenbankschema reicht aus.
3. **Prüfen.** Die [Suchtests](../app/src-tauri/tests/collection.rs) um die Mengenlogik mit kleinen unabhängigen Testdaten ergänzen. Die Zahlen oben dienen als zusätzliche Probe mit dem lokalen Import. Auch kurze Werte wie `+Ag +Gold`, reine Ausschlüsse, mehrteilige Werte, Katalognummern, doppelte Eingaben und Vorzeichenwechsel testen. Eine Abfrage über die Tastatur und dieselbe über das Menü müssen dieselben IDs in derselben Reihenfolge liefern.
4. **Im Alltag prüfen.** Bei null Treffern alle aktiven Bedingungen und „Letzten Filter entfernen“ zeigen. Strg+F bzw. ⌘F fokussiert die Suche, Escape verwirft die offene Bearbeitung. Bei 820 × 580 px und großer Schrift dürfen die Filter umbrechen. Plus, Minus und Entfernen haben eindeutige zugängliche Namen. Die Trefferzahl wird weiterhin vorgelesen. Beim Öffnen und Schließen einer Stufe bleiben Suchzustand und Scrollposition erhalten.
