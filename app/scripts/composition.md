# Zusammensetzung aus der Mineralformel

`src/composition.ts` rechnet offline mit der Formel aus `src/minerals.json`.
Die Tabelle enthält die 84 Elemente mit Standardatomgewicht aus den
[Standard Atomic Weights 2024 der CIAAW](https://ciaaw.org/atomic-weights.htm).
Bei den 14 Elementen mit Intervall verwendet die App den jeweiligen Einzelwert
aus den [Abridged Standard Atomic Weights 2024](https://ciaaw.org/abridged-atomic-weights.htm).
Bei Aktualisierungen beide Tabellen prüfen. Für Elemente ohne Standardwert
wird keine Isotopenmasse eingesetzt.

## Berechnung

Für jedes Element werden die Anzahlen aller Vorkommen pro Formeleinheit
addiert. Die Summe aller Anzahlen ergibt die Atomzahl. Die Summe der mit
dem jeweiligen Standardatomgewicht multiplizierten Anzahlen ergibt den
Zahlenwert der Formelmasse in u. Massenanteil und Atomanteil sind jeweils
der Beitrag des Elements geteilt durch die zugehörige Summe, mal 100.
Ladungen ändern die Atomzahl nicht. Elektronenmassen, Messunsicherheiten
und stufenspezifische Isotopenverteilungen bleiben unberücksichtigt.

Der Parser rechnet mit ganzen Tausendsteln. Er verwirft nicht darstellbare
Anzahlen. Massen und Anteile werden erst bei der Anzeige gerundet. Das
Diagramm zeigt bis zu zwei Nachkommastellen, unter 0,1 % zwei signifikante
Stellen. Nur reine Elemente werden mit 100 % ausgewiesen. Durch Rundung kann
die Summe der sichtbaren Anteile leicht von 100 % abweichen.

## Schreibweisen und Grenzen

- Die App erkennt Elementsymbole, normale und tiefgestellte Indizes,
  geschachtelte runde, eckige und geschweifte Klammern sowie eindeutige
  hochgestellte Ladungen wie in `Fe²⁺Fe³⁺₂O₄`.
- Mittelpunkte und Sternchen trennen Komponenten wie in `CaSO₄·2H₂O`.
  Ein Vorfaktor gilt für die gesamte Komponente. Feste Dezimalanteile
  wie `Ag₁.₁Hg₀.₉` und `CaSO₄·0.5H₂O` bleiben erhalten. Bei einem normalen
  Punkt zwischen normal geschriebenen Indizes wie in `CuSO4.5H2O` bleibt
  die Zuordnung offen.
- Bei alternativen Besetzungen wie `(Mg,Fe)₂SiO₄`, Leerstellen, Variablen,
  Bereichen, unbekannten Symbolen oder unvollständiger Syntax entfällt die
  gesamte Berechnung. Die Eingabe ist auf 512 Zeichen und 16 Klammerebenen
  begrenzt.
- Das Ergebnis beschreibt die hinterlegte Idealformel. Die App prüft weder
  die chemische Plausibilität der Quelldaten noch die Zusammensetzung einer
  konkreten Stufe.

Der Katalogtest in `tests/composition.test.mjs` prüft die Summen aller
berechneten Einträge. Aus dem Ordner `app` starten mit
`node --experimental-strip-types --test tests/composition.test.mjs`.
