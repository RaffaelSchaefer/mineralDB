import { t } from "./i18n.ts";
import type { Meta, Prefs } from "./api";
import { fieldLabels } from "./factFields.ts";
import { customFieldTemplates, fieldKinds } from "./customFieldTemplates.ts";

export const settingsTabs = [
  "Allgemein",
  "Funktionen",
  "Eigene Felder",
  "Fotos",
  "Daten & Sicherung",
  "Experimente",
] as const;
export type SettingsTab = (typeof settingsTabs)[number];
const englishTabs: Record<SettingsTab, string> = {
  Allgemein: "General",
  Funktionen: "Features",
  "Eigene Felder": "Custom fields",
  Fotos: "Photos",
  "Daten & Sicherung": "Data & backup",
  Experimente: "Experiments",
};
export function tabLabel(tab: SettingsTab) {
  return t(tab, englishTabs[tab]);
}
export type SettingsView = {
  tab: SettingsTab;
  query: string;
  focusMcp?: boolean;
};

export type Setting = {
  id:
    | Exclude<keyof Prefs, "factFields">
    | "tutorial"
    | "licenses"
    | "customFields"
    | "chooseFolder"
    | "indexPhotos"
    | "showHidden"
    | "mcp"
    | "mcpAcquisition"
    | "mcpCustomFields"
    | "mcpHtmlFolder"
    | "mcpConfig"
    | "mcpCommand"
    | "saveUnassigned"
    | "backup"
    | "restore"
    | "import"
    | "export";
  title: string;
  hint?: string;
  keywords?: string;
  available?: (context: Context) => boolean;
};

type Group = {
  tab: SettingsTab;
  title: string;
  rows: Setting[];
  note?: string;
};
type Context = Pick<Meta, "count" | "unassigned"> &
  Partial<Pick<Meta, "customFields">> &
  Pick<Prefs, "mapEnabled"> & { mcp: Meta["mcp"]["access"] };

export const themes = () => ({
  light: t("Hell", "Light"),
  dark: t("Dunkel", "Dark"),
  system: t("Wie System", "System"),
});
export const sizes = () => [
  t("Normal", "Normal"),
  t("Groß", "Large"),
  t("Sehr groß", "Extra large"),
];

type Text = readonly [de: string, en: string];
export const mcpAccess = [
  {
    value: "off",
    title: ["Aus", "Off"],
    hint: ["Kein Zugriff auf deine Sammlung.", "No access to your collection."],
  },
  {
    value: "read",
    title: ["Nur lesen", "Read only"],
    hint: [
      "Der Assistent kann Stufen, Fundorte, die Etikettenliste, Fotovorschauen und Etikettenvorschauen abrufen. Er kann HTML-Exporte vorab prüfen.",
      "The assistant can view specimens, localities, the label list, photo previews and label previews. It can preview HTML exports.",
    ],
  },
  {
    value: "suggest",
    title: ["Lesen und vorschlagen", "Read and suggest"],
    hint: [
      "Du prüfst neue Stufen, Änderungen an Stufen und Fundorten, Etikettendesigns und Druckaufträge in der App. Einen Exportordner kannst du separat freigeben.",
      "You review new specimens, changes to specimens and localities, label designs and print jobs in the app. You can authorize an export folder separately.",
    ],
  },
] satisfies { value: Meta["mcp"]["access"]; title: Text; hint: Text }[];

type Section = {
  tab: SettingsTab;
  title: Text;
  note?: Text;
  rows: (Omit<Setting, "title" | "hint"> & { title: Text; hint?: Text })[];
};

const groups: Section[] = [
  {
    tab: "Allgemein",
    title: ["Darstellung", "Appearance"],
    rows: [
      {
        id: "language",
        title: ["Sprache", "Language"],
        hint: [
          "Gilt sofort für die gesamte App auf diesem Gerät.",
          "Changes the app language immediately on this device.",
        ],
        keywords: "Deutsch German Englisch English Sprache Language",
      },
      {
        id: "theme",
        title: ["Farbschema", "Color scheme"],
        hint: [
          "Mit „Wie System“ folgt die App dem Farbschema deines Geräts.",
          "Choose System to use your device’s color scheme.",
        ],
        keywords:
          "Hell Dunkel Wie System " +
          " Design Farben Modus Dunkelmodus Dark Mode Light Theme",
      },
      {
        id: "size",
        title: ["Schriftgröße", "Font size"],
        hint: [
          "Halte Strg oder ⌘ gedrückt und drücke + oder −.",
          "Hold Ctrl or ⌘ and press + or −.",
        ],
        keywords:
          "Normal Groß Sehr groß Large Extra large " +
          " Textgröße Zoom vergrößern verkleinern Text size",
      },
    ],
  },
  {
    tab: "Allgemein",
    title: ["Währung", "Currency"],
    rows: [
      {
        id: "convert",
        title: [
          "DM-Werte zusätzlich in Euro anzeigen",
          "Show DM values in euros as well",
        ],
        hint: [
          "Die Originalbeträge bleiben in D-Mark gespeichert. 1 € entspricht 1,95583 DM.",
          "Original amounts stay in Deutsche marks. €1 equals DM 1.95583.",
        ],
        keywords: "Geld Preis Umrechnung Deutsche Mark currency convert price",
      },
    ],
  },
  {
    tab: "Allgemein",
    title: ["Hilfe", "Help"],
    rows: [
      {
        id: "tutorial",
        title: ["Erste Schritte", "Getting started"],
        hint: [
          "Lerne in einem kurzen Rundgang die Sammlung kennen.",
          "Take a quick tour of your collection.",
        ],
        keywords:
          "Tutorial starten Einführung Anleitung Rundgang starten Start tutorial guide take a tour",
      },
      {
        id: "licenses",
        title: ["Lizenzhinweise", "License notices"],
        keywords: "Lizenzen Drittanbieter Open Source Licenses",
      },
    ],
  },
  {
    tab: "Funktionen",
    title: ["Ansichten und Werkzeuge", "Views and tools"],
    note: [
      "Die Auswahl gilt für dieses Gerät. Daten und Designs bleiben beim Ausschalten erhalten.",
      "These settings apply to this device. Turning a feature off preserves your data and designs.",
    ],
    rows: [
      {
        id: "galleryEnabled",
        title: ["Fotogalerie", "Photo gallery"],
        hint: [
          "Zeigt „Fotos“ in der Seitenleiste.",
          "Show Photos in the sidebar.",
        ],
        keywords: "Bilder Pictures",
      },
      {
        id: "mapEnabled",
        title: ["Fundstellenkarte", "Locality map"],
        hint: [
          "Öffne die Karte über die Seitenleiste oder direkt aus einer Stufe.",
          "Open the map from the sidebar or directly from a specimen.",
        ],
        keywords:
          "Fundorterkennung Fundorte automatisch erkennen Position Koordinaten coordinates map location suggestions",
      },
      {
        id: "labelsEnabled",
        title: ["Etiketten", "Labels"],
        hint: [
          "Sammle Stufen in der Etikettenliste, gestalte und drucke Etiketten.",
          "Add specimens to the label list, design and print labels.",
        ],
        keywords:
          "Drucken Druck PDF Vorlage Design Dosengröße Dosenformat Vorbesitz Blattprofil QR-Code Link Logo Icon Hintergrundbild Deckkraft template printing box size previous owner paper profile background image opacity",
      },
      {
        id: "excelEnabled",
        title: ["Liste als Excel", "Excel export in the list"],
        hint: [
          "Zeigt die Export-Schaltfläche für Treffer und markierte Stufen.",
          "Show the export button for search results and selected specimens.",
        ],
        keywords: "Auswahl xlsx Tabelle exportieren selection spreadsheet",
      },
      {
        id: "htmlEnabled",
        title: ["Liste als HTML", "HTML export in the list"],
        hint: [
          "Speichere Treffer oder markierte Stufen als Webgalerie mit Fotos.",
          "Save results or selected specimens as a web gallery with photos.",
        ],
        keywords:
          "Mineralienkabinett Webseite Auswahl exportieren Base64 offline website export selection",
      },
    ],
  },
  {
    tab: "Funktionen",
    title: ["Nachschlagen", "Reference"],
    rows: [
      {
        id: "mineralFacts",
        title: ["Kenndaten anzeigen", "Show mineral properties"],
        hint: [
          "Wähle die sichtbaren Mineralwerte für alle Stufen. Die Daten sind offline verfügbar.",
          "Choose which properties appear for all specimens. The reference data is available offline.",
        ],
        keywords:
          "Mineral Eigenschaften Felder eigene Änderungen Werte bearbeiten ergänzen my changes edit values Wikidata Massenanteil Atomanteil mass fraction atomic fraction fields properties " +
          Object.values(fieldLabels).flat().join(" "),
      },
      {
        id: "atlas",
        title: [
          "Links zum Mineralienatlas anzeigen",
          "Show links to Mineralienatlas",
        ],
        hint: [
          "Erst beim Öffnen im Browser erhält mineralienatlas.de den Mineralnamen oder den gespeicherten Fundort-Link.",
          "The site receives the mineral name or saved locality link only when you open it in your browser.",
        ],
        keywords: "Web Internet",
      },
      {
        id: "locationSuggestions",
        available: ({ mapEnabled }) => mapEnabled,
        title: [
          "Fundorterkennung auf der Karte anbieten",
          "Offer locality suggestions on the map",
        ],
        hint: [
          "Der lokale Abgleich mit Wikidata, GeoNames und OpenStreetMap startet auf Wunsch. Gespeicherte Positionen bleiben erhalten.",
          "Start a local search of Wikidata, GeoNames and OpenStreetMap on demand. Saved positions stay in place.",
        ],
        keywords: "Fundorte automatisch erkennen suggest locations",
      },
    ],
  },
  {
    tab: "Eigene Felder",
    title: ["Eigene Felder", "Custom fields"],
    rows: [
      {
        id: "customFields",
        title: [
          "Zusätzliche Angaben pro Stufe",
          "Extra details for each specimen",
        ],
        hint: [
          "Lege Felder für diese Sammlung an. Beim Bearbeiten kannst du die Werte auch für vorhandene Stufen eintragen.",
          "Add fields to this collection. You can fill them in when editing existing specimens, too.",
        ],
        keywords: [
          "Feld anlegen bearbeiten umbenennen löschen Vorlagen Einheit Größe Maße Abmessungen",
          "add edit rename delete templates unit size dimensions",
          ...Object.values(fieldKinds).flat(),
          ...customFieldTemplates.flatMap(({ name, unit }) => [...name, unit]),
        ].join(" "),
      },
    ],
  },
  {
    tab: "Fotos",
    title: ["Fotoordner", "Photo folder"],
    rows: [
      {
        id: "chooseFolder",
        title: ["Speicherort", "Folder location"],
        hint: [
          "Die Sammlung speichert nur den Dateipfad. Deine Fotos bleiben am ursprünglichen Ort.",
          "The collection stores only the file path. Your photos stay in their original location.",
        ],
        keywords:
          "Ordner wählen ändern Bilder Verzeichnis Pfad Fotos zuordnen choose folder match photos",
      },
      {
        id: "indexPhotos",
        title: ["Automatische Zuordnung", "Automatic matching"],
        hint: [
          "Der Fotoindex durchsucht auch Unterordner. Er eignet sich für Dateinamen, die mit der Stufennummer beginnen, etwa „M-2043 Fluorit.jpg“. Verknüpfungen zu fehlenden Dateien werden entfernt.",
          "The photo index also searches subfolders. It works best when file names start with the specimen number, such as “M-2043 Fluorit.jpg”. Links to missing files are removed.",
        ],
        keywords:
          "Fotos zuordnen Fotoindex suchen Bilder verknüpfen aktualisieren photo index match photos",
      },
      {
        id: "saveUnassigned",
        available: ({ unassigned }) => unassigned > 0,
        title: ["Fotos ohne Zuordnung", "Unmatched photos"],
        hint: [
          "Speichere die offenen Fotos des letzten Suchlaufs als Excel-Liste.",
          "Save a list of unmatched photos from the last search as an Excel file.",
        ],
        keywords: "Offene Fotos exportieren xlsx export unmatched",
      },
    ],
  },
  {
    tab: "Fotos",
    title: ["Sichtbarkeit", "Visibility"],
    rows: [
      {
        id: "showHidden",
        title: ["Ausgeblendete Fotos anzeigen", "Show hidden photos"],
        hint: [
          "Macht ausgeblendete Bilder auf diesem Gerät wieder sichtbar.",
          "Make hidden photos visible again on this device.",
        ],
        keywords: "einblenden versteckt hidden",
      },
    ],
  },
  {
    tab: "Daten & Sicherung",
    title: ["Sicherung", "Backup"],
    rows: [
      {
        id: "backup",
        title: ["Sammlung sichern", "Back up collection"],
        hint: [
          "Enthält Stufen, eigene Kenndaten und Felder, Papierkorb, Fundorte, Fotopfade, Etikettenliste und Designs. Sichere die Fotodateien separat.",
          "Saves specimens, custom mineral properties and fields, trash, localities, photo paths, the label list and designs. Back up photo files separately.",
        ],
        keywords: "Jetzt sichern Backup Sicherheitskopie SQLite Datenbank",
      },
      {
        id: "restore",
        title: ["Sammlung wiederherstellen", "Restore collection"],
        hint: [
          "Ersetzt die aktuelle Sammlung durch eine Sicherung. Vorher wird die bisherige Datenbank automatisch gesichert.",
          "Replace your current collection with a backup. The app backs up your current database first.",
        ],
        keywords: "Backup laden zurückspielen SQLite restore load backup",
      },
    ],
  },
  {
    tab: "Daten & Sicherung",
    title: ["Daten", "Data"],
    rows: [
      {
        id: "import",
        available: ({ count }) => count === 0,
        title: ["Sammlung importieren", "Import collection"],
        hint: [
          "Für den Import in die leere Sammlung brauchst du eine ODS-Datei im ursprünglichen Sammlungsformat mit 13 festgelegten Spalten.",
          "Importing into an empty collection requires an ODS file in the original collection format with 13 specific columns.",
        ],
        keywords: "ODS importieren LibreOffice",
      },
      {
        id: "export",
        available: ({ count }) => count > 0,
        title: ["Excel-Export", "Excel export"],
        hint: [
          "Exportiert die gesamte Sammlung als Excel-Tabelle (.xlsx).",
          "Export the entire collection as an Excel spreadsheet (.xlsx).",
        ],
        keywords: "Excel-Datei exportieren Datenbank Mineralien.sqlite",
      },
    ],
  },
  {
    tab: "Experimente",
    title: ["KI-Assistenten", "AI assistants"],
    rows: [
      {
        id: "mcp",
        title: ["Zugriff auf die Sammlung", "Access to the collection"],
        hint: [
          "Der Anbieter deines KI-Assistenten erhält die abgefragten Daten.",
          "Your AI assistant’s provider receives the data it requests.",
        ],
        keywords:
          mcpAccess
            .flatMap(({ title, hint }) => [...title, ...hint])
            .join(" ") +
          " Vorschläge suggestions schreiben ändern write change verkleinerte Fotos reduced-size photos " +
          "MCP Server Model Context Protocol Claude KI AI künstliche Intelligenz Datenschutz privacy",
      },
      {
        id: "mcpAcquisition",
        available: ({ mcp }) => mcp !== "off",
        title: ["Erwerb und Wert einbeziehen", "Include acquisition and value"],
        hint: [
          "Gibt auch Erwerbsart, Quelle, Vorbesitz, Jahr, Preis und Wert frei.",
          "Also share acquisition type, source, previous owner, year, price and value.",
        ],
        keywords: "MCP Claude KI AI Datenschutz privacy",
      },
      {
        id: "mcpCustomFields",
        available: ({ mcp }) => mcp !== "off",
        title: ["Eigene Felder einbeziehen", "Include custom fields"],
        hint: [
          "Gibt alle eigenen Felder mit Namen, Typen, Einheiten und Werten frei, auch ausgeblendete Spalten. Dazu können private Angaben wie der Aufbewahrungsort gehören.",
          "Shares all custom field names, types, units and values, including hidden columns. These may contain private details such as storage locations.",
        ],
        keywords: "MCP Claude KI AI Datenschutz privacy",
      },
      {
        id: "mcpHtmlFolder",
        available: ({ mcp }) => mcp === "suggest",
        title: ["Ordner für HTML-Exporte", "HTML export folder"],
        hint: [
          "Im freigegebenen Ordner darf der Assistent ohne weitere Rückfrage HTML-Galerien mit sichtbaren Fotos speichern. Jeder Export erhält einen neuen Unterordner. Der Export lässt private Felder aus, lädt nichts hoch und überschreibt keine Dateien.",
          "The assistant can save HTML galleries with visible photos in the authorized folder without asking again. Each export gets a new subfolder. Exports exclude private fields and never upload or overwrite files.",
        ],
        keywords:
          "MCP KI AI Claude Webgalerie website Webseite Exportordner Ordner freigeben wechseln Freigabe aufheben allow change folder revoke access",
      },
      {
        id: "mcpConfig",
        available: ({ mcp }) => mcp !== "off",
        title: [
          "Claude Desktop und andere Programme",
          "Claude Desktop and other programs",
        ],
        hint: [
          "Öffne in Claude Desktop „Einstellungen → Entwickler → Konfiguration bearbeiten“, füge den Eintrag ein und starte Claude neu. Gibt es „mcpServers“ dort schon, ergänze darin nur „crystal-journey“.",
          "In Claude Desktop, open Settings → Developer → Edit Config, add this entry and restart Claude. If the file already contains “mcpServers”, add only “crystal-journey” to it.",
        ],
        keywords:
          "MCP KI AI verbinden einrichten connect setup JSON Eintrag kopieren Copy entry",
      },
      {
        id: "mcpCommand",
        available: ({ mcp }) => mcp !== "off",
        title: ["Claude Code", "Claude Code"],
        hint: [
          "Führe diesen Befehl einmal im Terminal aus.",
          "Run this command once in your terminal.",
        ],
        keywords:
          "MCP KI AI verbinden einrichten connect setup Befehl kopieren Copy command",
      },
    ],
  },
];

// Deutsche Suchbegriffe auch ohne Umlaute oder mit ae, oe, ue finden.
function normalize(text: string) {
  return text
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replaceAll("ß", "ss")
    .replace(/([aou])e/g, "$1");
}

export function settingsGroups(
  query: string,
  tab: SettingsTab,
  context: Context,
): Group[] {
  const words = normalize(query.trim()).split(/\s+/).filter(Boolean);
  const result: Group[] = [];
  for (const section of groups) {
    if (!words.length && section.tab !== tab) continue;
    // Search both languages so the match stays visible when switching languages.
    const areas =
      section.tab === "Daten & Sicherung" && !query.includes("&")
        ? []
        : [section.tab, englishTabs[section.tab]];
    const rows: Setting[] = [];
    for (const row of section.rows) {
      if (row.available && !row.available(context)) continue;
      if (words.length) {
        const text = normalize(
          [
            ...areas,
            ...section.title,
            ...row.title,
            ...(row.hint ?? []),
            row.keywords,
            ...(row.id === "customFields"
              ? (context.customFields ?? []).flatMap(({ name, unit }) => [
                  name,
                  unit,
                ])
              : []),
          ].join(" "),
        );
        if (!words.every((word) => text.includes(word))) continue;
      }
      rows.push({
        ...row,
        title: t(...row.title),
        hint: row.hint && t(...row.hint),
      });
    }
    if (rows.length)
      result.push({
        tab: section.tab,
        title: t(...section.title),
        note: section.note && t(...section.note),
        rows,
      });
  }
  return result;
}
