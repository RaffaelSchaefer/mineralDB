// In der ODS-Sammlung liegen 99,9 % der expliziten mm-Angaben bei höchstens
// 220 mm. Kleine Kristalle von 0,1 mm kommen ebenfalls vor.
const largeSizeMm = 300;
const amount = /[-−]?(?:\d+(?:[.,]\d+)?|[.,]\d+)/.source;
const unit = /mm|cm|m/.source;

// „51 mm x 22 mm“ und „4 × 3 × 0,4 cm“ – die letzte Einheit ist Pflicht.
const leadingAxis = String.raw`(?:${amount}(?:\s*(?:${unit}))?\s*[x×]\s*)`;
const dimensions = new RegExp(
  String.raw`(?:^|[^\p{L}\d.,/-])(${leadingAxis}{0,2}${amount}\s*(${unit}))(?![\p{L}\d²³])`,
  "giu",
);
const axis = new RegExp(String.raw`(${amount})\s*(${unit})?`, "gi");

export function measurementWarning(form: string): string | undefined {
  // In Alttexten stehen auch „Fundjahr 2020,29 mm“ und Bereiche wie „1 -2 mm“.
  const text = form
    .replace(/jahr\s+\d{4},/gi, " ")
    .replace(/(\d)\s+-(?=\d)/g, "$1–");
  for (const [, chain, lastUnit] of text.matchAll(dimensions)) {
    // Eine einzelne Meterangabe kann die Höhe der Fundstelle beschreiben.
    if (lastUnit.toLowerCase() === "m" && !/[x×]/i.test(chain)) continue;
    for (const [, value, explicitUnit] of chain.matchAll(axis)) {
      const u = (explicitUnit ?? lastUnit).toLowerCase();
      const n = Number(value.replace(",", ".").replace("−", "-"));
      const mm = n * (u === "m" ? 1000 : u === "cm" ? 10 : 1);
      if (mm <= 0 || mm > largeSizeMm) {
        return `Das Maß ${value.replace(".", ",")} ${u} ist ungewöhnlich. Bitte Zahl und Einheit prüfen.`;
      }
    }
  }
}
