export type Language = "de" | "en";
export const languages = { de: "Deutsch", en: "English" } as const;

export function readLanguage(value: unknown): Language {
  return value === "en" ? "en" : "de";
}

// Settings and setup switch the language before updating React state. Workers
// have their own module instance. Keep the helpers usable without a DOM.
let current: Language = "de";
export function setLanguage(next: Language) {
  current = next;
  if (typeof document !== "undefined") document.documentElement.lang = next;
}
export function language() {
  return current;
}
export function t<D extends string, E extends string>(de: D, en: E): D | E {
  return current === "en" ? en : de;
}
export function locale() {
  return t("de-DE", "en-US");
}

export function localizeError(message: string) {
  if (language() === "de") return message;
  // Tauri serializes anyhow context and the original cause separated by ": ".
  return message
    .split(": ")
    .map((part, index, parts) => {
      const translated = nativeErrors.get(part);
      if (!translated)
        return part
          .replace(
            /^Unbekannte Datenbankversion (\d+)\.$/,
            "Unknown database version $1.",
          )
          .replace(/^Unbekanntes Zeichen (&[^;]+;)$/, "Unknown character $1");
      return index < parts.length - 1
        ? translated.replace(/\.$/, "")
        : translated;
    })
    .join(": ");
}

const nativeErrors = new Map([
  [
    "Die Sammlung konnte vor der Aktualisierung nicht gesichert werden.",
    "Could not back up the collection before updating.",
  ],
  [
    "Die Sammlung konnte nicht aktualisiert werden.",
    "Could not update the collection.",
  ],
  [
    "Die gespeicherten Kenndaten sind ungültig.",
    "The saved mineral properties are invalid.",
  ],
  [
    "Bitte die eingegebenen Kenndaten prüfen.",
    "Check the mineral properties you entered.",
  ],
  ["Ungültige Mineralbezeichnung.", "Invalid mineral name."],
  [
    "Quelle oder Anmerkung darf höchstens 1.000 Zeichen enthalten.",
    "The source or note can contain up to 1,000 characters.",
  ],
  ["Ungültige Etikettengröße.", "Invalid label dimensions."],
  ["Ungültiger Vorbesitz.", "Invalid previous owner."],
  ["Ungültige Designbibliothek.", "Invalid design library."],
  ["Datenbank nicht verfügbar.", "Database unavailable."],
  [
    "GitHub konnte nicht im Standardbrowser geöffnet werden.",
    "Could not open GitHub in your default browser.",
  ],
  ["Das Update hat nicht geklappt", "The update failed"],
  [
    "Der Dateiname ist schon vergeben. Bitte einen neuen Namen wählen.",
    "A file with that name already exists. Choose a different name.",
  ],
  ["Kein Zielordner", "No destination folder"],
  [
    "Keine gültige Sicherung für Crystal journey.",
    "This is not a valid Crystal journey backup.",
  ],
  [
    "Die Tabellen der Sicherung passen nicht zu Crystal journey.",
    "The backup tables are incompatible with Crystal journey.",
  ],
  [
    "Die Sicherung enthält ungültige Verweise.",
    "The backup contains invalid references.",
  ],
  [
    "Die Sammlung enthält ungültige Verweise.",
    "The collection contains invalid references.",
  ],
  [
    "Wiederherstellung fehlgeschlagen. KI-Freigaben sind deaktiviert und vorhandene Vorschläge archiviert. Sicherheitskopie",
    "Restore failed. AI permissions are off and any pending suggestions have been archived. Safety backup",
  ],
  [
    "Ein Feld ist zu lang für Excel. Eine Zelle darf höchstens 32.767 Zeichen enthalten.",
    "A field is too long for Excel. A cell can contain up to 32,767 characters.",
  ],
  [
    "Zu viele Zeilen für Excel. Bitte höchstens 1.048.575 Einträge auswählen.",
    "Too many rows for Excel. Select up to 1,048,575 entries.",
  ],
  [
    "Fotodatei nicht gefunden oder nicht lesbar",
    "Photo file missing or unreadable",
  ],
  ["Dieses Fotoformat wird nicht unterstützt.", "Unsupported photo format."],
  ["Bitte das Mineral eintragen.", "Enter the mineral name."],
  ["Ungültige Erwerbsart.", "Invalid acquisition type."],
  ["Bitte das Jahr vierstellig eintragen.", "Enter a four-digit year."],
  ["Ungültiger Wert.", "Invalid value."],
  [
    "Die Währung darf nicht geändert werden.",
    "The currency cannot be changed.",
  ],
  ["Neue Werte bitte in Euro erfassen.", "Enter new values in euros."],
  ["Bitte die doppelte Nummer bestätigen.", "Confirm the duplicate number."],
  ["Foto nicht gefunden.", "Photo not found."],
  [
    "Diese Stufe ist nicht mehr in deiner Sammlung.",
    "This specimen is no longer in your collection.",
  ],
  [
    "Dieser ältere Vorschlag lässt sich keiner Stufe sicher zuordnen. Bitte den Assistenten um einen neuen Vorschlag.",
    "This older suggestion cannot be reliably matched to a specimen. Ask your assistant for a new suggestion.",
  ],
  ["Dieser Vorschlag ist nicht lesbar.", "This suggestion could not be read."],
  [
    "Ein eigenes Feld wurde geändert oder gelöscht.",
    "A custom field was changed or deleted.",
  ],
  ["Unbekanntes Textfeld.", "Unknown text field."],
  [
    "Ungültiges Steuerzeichen im Suchtext.",
    "Invalid control character in the search text.",
  ],
  [
    "Bitte höchstens 64 Volltextbegriffe verwenden.",
    "Use up to 64 full-text search terms.",
  ],
  ["Bitte den Fotoordner erneut auswählen.", "Select the photo folder again."],
  ["Bitte eine Tabelle auswählen.", "Choose a spreadsheet."],
  ["Die Datei konnte nicht geöffnet werden.", "Could not open the file."],
  [
    "Wähle eine XLSX-, ODS- oder CSV-Datei.",
    "Choose an XLSX, ODS or CSV file.",
  ],
  ["Die Tabelle ist zu groß.", "The spreadsheet is too large."],
  [
    "Die Excel-Datei konnte nicht gelesen werden.",
    "Could not read the Excel file.",
  ],
  [
    "Die ODS-Datei konnte nicht gelesen werden.",
    "Could not read the ODS file.",
  ],
  [
    "Die CSV-Datei konnte nicht gelesen werden.",
    "Could not read the CSV file.",
  ],
  ["Bitte ein Tabellenblatt auswählen.", "Choose a worksheet."],
  [
    "Ungültiges Trennzeichen oder ungültige Zeichenkodierung.",
    "Invalid delimiter or encoding.",
  ],
  ["Bitte die Spaltenzuordnung prüfen.", "Check the column mapping."],
  ["Bitte eine Spalte für das Mineral wählen.", "Choose a mineral column."],
  ["Bitte die Tabelle zuerst prüfen.", "Review the spreadsheet first."],
  ["Bitte die Fotos erneut auswählen.", "Select the photos again."],
  ["Fundort nicht gefunden.", "Locality not found."],
  ["Ungültige Koordinaten.", "Invalid coordinates."],
  [
    "Dieser Fundort ist nicht mehr in deiner Sammlung.",
    "This locality is no longer in your collection.",
  ],
  [
    "Die ID gehört inzwischen zu einem anderen Fundort.",
    "This ID now belongs to a different locality.",
  ],
  ["Bitte zuerst den Fotoordner wählen.", "Choose a photo folder first."],
  [
    "Die Einrichtung konnte nicht abgeschlossen werden.",
    "Setup could not be completed.",
  ],
  [
    "Im Fotoordner wurden keine Fotos (JPG, PNG, WebP) gefunden. Bestehende Verknüpfungen bleiben erhalten.",
    "No photos (JPG, PNG, WebP) were found in this folder. Existing links were kept.",
  ],
  [
    "Der Fotoordner ist nicht erreichbar. Verbinde das Laufwerk oder ändere die Auswahl.",
    "The photo folder is unavailable. Connect the drive or select another folder.",
  ],
  [
    "Die ODS-Datei konnte nicht geöffnet werden.",
    "Could not open the ODS file.",
  ],
  ["Die Datei enthält keine Stufen.", "The file contains no specimens."],
  [
    "Keine Fotos gefunden. Überspringe die Fotopfade oder wähle einen Ordner für den Index.",
    "No photos found. Skip the photo paths or choose a folder to index.",
  ],
  [
    "Ein Erstimport ist nur in eine leere Sammlung möglich.",
    "Importing requires an empty collection.",
  ],
  [
    "Diese Stufe ist nicht mehr in der Sammlung.",
    "This specimen is no longer in the collection.",
  ],
  [
    "Diese Stufe ist nicht mehr im Papierkorb.",
    "This specimen is no longer in the trash.",
  ],
  [
    "Bitte einen HTTPS-Link zum Lexikon oder einen Kurzlink von mineralienatlas.de einfügen.",
    "Enter an HTTPS link to the encyclopedia or a short link from mineralienatlas.de.",
  ],
  [
    "Der Mineralienatlas konnte nicht im Standardbrowser geöffnet werden.",
    "Could not open Mineralienatlas in the default browser.",
  ],
  ["Ungültiger Link zur Ortsquelle.", "Invalid locality source link."],
  [
    "Die Ortsquelle konnte nicht im Standardbrowser geöffnet werden.",
    "Could not open the locality source in the default browser.",
  ],
  [
    "Bitte mindestens einen Fundort auswählen.",
    "Select at least one locality.",
  ],
  [
    "Ungültiger oder doppelter Fundortvorschlag.",
    "Invalid or duplicate locality suggestion.",
  ],
  [
    "Die Druckdatei konnte nicht erstellt werden.",
    "Could not create the print file.",
  ],
  [
    "Die Etiketten konnten nicht im PDF-Programm geöffnet werden.",
    "Could not open the labels in the PDF viewer.",
  ],
  [
    "Der Druckdialog konnte nicht gestartet werden.",
    "Could not open the print dialog.",
  ],
  ["Der Druckdialog wurde unterbrochen.", "The print dialog was interrupted."],
  [
    "Der Druckdialog braucht den Hauptthread.",
    "Printing requires the main thread.",
  ],
  [
    "Die PDF-Datei konnte nicht zum Drucken gelesen werden.",
    "Could not read the PDF for printing.",
  ],
  ["Die PDF-Datei enthält keine Seiten.", "The PDF has no pages."],
  ["Die erste PDF-Seite fehlt.", "The first page of the PDF is missing."],
  [
    "Der Druckauftrag konnte nicht erstellt werden.",
    "Could not create the print job.",
  ],
  [
    "Die PDF-Datei konnte nicht übertragen werden.",
    "Could not transfer the PDF.",
  ],
  [
    "Die PDF-Datei ist ungültig oder unvollständig.",
    "The PDF is invalid or incomplete.",
  ],
  ["Unbekannte Aktion für die Etiketten.", "Unknown label action."],
  ["Die PDF-Datei konnte nicht gespeichert werden.", "Could not save the PDF."],
]);
