import type { CustomField } from "./api";
import { t } from "./i18n.ts";

// Ohne Umweg über Gleitkommazahlen bleiben auch sehr kleine Messwerte exakt.
export function customInputValue(field: Pick<CustomField, "kind">, value = "") {
  return field.kind === "number" ? value.replace(".", t(",", ".")) : value;
}

export function formatCustomValue(
  field: Pick<CustomField, "kind" | "unit">,
  value = "",
) {
  if (!value) return "";
  if (field.kind === "date") {
    const [year, month, day] = value.split("-");
    return t(`${day}.${month}.${year}`, `${month}/${day}/${year}`);
  }
  const text = customInputValue(field, value);
  return field.unit ? text + " " + field.unit : text;
}

export function decimalValue(input: string): string | undefined {
  const match = /^([+-]?)(\d*)(?:[.,](\d+))?$/u.exec(input.trim());
  if (!match || (!match[2] && !match[3])) return;
  const whole = match[2].replace(/^0+/, "") || "0";
  const fraction = (match[3] ?? "").replace(/0+$/, "");
  if (fraction.length > 15 || (whole + fraction).replace(/^0+/, "").length > 15)
    return;
  const sign = match[1] === "-" && (whole !== "0" || fraction) ? "-" : "";
  return sign + whole + (fraction ? "." + fraction : "");
}

// Unfertige Zahlen dürfen Vorschläge liefern, aber noch keinen eigenen Filter.
export function customFilterInput(
  field: CustomField | undefined,
  term: string,
): { candidate?: string; error?: string } {
  if (!field || !term) return { candidate: term };
  if (
    field.kind === "number" &&
    /^(?:[+-]|[+-]?\d*[.,])$/.test(term) &&
    decimalValue(term + "0") !== undefined
  )
    return {};
  const error = customValueError(field, term);
  if (error) return { error };
  return { candidate: field.kind === "number" ? decimalValue(term) : term };
}

export function customValueError(field: CustomField, input: string) {
  const value = input.trim();
  if (!value) return;
  if (field.kind === "number" && decimalValue(value) === undefined)
    return /^[+-]?(?:\d+|\d*[.,]\d+)$/.test(value)
      ? t("Höchstens 15 Stellen eingeben.", "Use up to 15 digits.")
      : t(
          "Zahl ohne Einheit, z. B. 12,5.",
          "Enter a number, e.g. 12.5, without a unit.",
        );
  if (field.kind === "date") {
    const date = new Date(value + "T00:00:00Z");
    if (
      !/^\d{4}-\d{2}-\d{2}$/.test(value) ||
      value.startsWith("0000") ||
      !Number.isFinite(date.getTime()) ||
      !date.toISOString().startsWith(value)
    )
      return t(
        "Bitte ein gültiges Datum eingeben.",
        "Enter a valid calendar date.",
      );
  }
  if (field.kind === "text" && /[\r\n]/.test(input))
    return t("Bitte nur eine Zeile eingeben.", "Enter a single line of text.");
  if (input.includes("\0") || input.includes("\u001f"))
    return t("Bitte Steuerzeichen entfernen.", "Remove control characters.");
  if (Array.from(value).length > 32767)
    return t(
      "Maximal 32.767 Zeichen eingeben.",
      "Enter up to 32,767 characters.",
    );
}
