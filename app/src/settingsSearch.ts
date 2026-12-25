import type { Meta, Prefs } from "./api";
import { fieldLabels } from "./factFields.ts";

export const settingsTabs = [
  "Allgemein",
  "Funktionen",
  "Fotos",
  "Daten & Sicherung",
] as const;
export type SettingsTab = (typeof settingsTabs)[number];
export type SettingsView = { tab: SettingsTab; query: string };

export type Setting = {
  id:
    | Exclude<keyof Prefs, "factFields">
    | "tutorial"
    | "licenses"
    | "chooseFolder"
    | "indexPhotos"
    | "showHidden"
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
type Context = Pick<Meta, "count" | "unassigned"> & Pick<Prefs, "mapEnabled">;

export const themes = { light: "Hell", dark: "Dunkel", system: "Wie System" };
export const sizes = ["Normal", "Groß", "Sehr groß"];

const groups: Group[] = [
  {
    tab: "Allgemein",
    title: "Darstellung",
    rows: [
      {
        id: "theme",
        title: "Farbschema",
        hint: "Mit „Wie System“ folgt die App dem Farbschema deines Geräts.",
        keywords:
          Object.values(themes).join(" ") +
          " Design Farben Modus Dunkelmodus Dark Mode Light Theme",
      },
      {
        id: "size",
        title: "Schriftgröße",
        hint: "Halte Strg oder ⌘ gedrückt und drücke + oder −.",
        keywords: sizes.join(" ") + " Textgröße Zoom vergrößern verkleinern",
      },
    ],
  },
  {
    tab: "Allgemein",
    title: "Währung",
    rows: [
      {
        id: "convert",
        title: "DM-Werte zusätzlich in Euro anzeigen",
        hint: "Die Originalbeträge bleiben in D-Mark gespeichert. 1 € entspricht 1,95583 DM.",
        keywords: "Geld Preis Umrechnung Deutsche Mark",
      },
    ],
  },
  {
    tab: "Allgemein",
    title: "Hilfe",
    rows: [
      {
        id: "tutorial",
        title: "Erste Schritte",
        hint: "Lerne in einem kurzen Rundgang die Sammlung kennen.",
        keywords: "Tutorial starten Einführung Anleitung Rundgang",
      },
      {
        id: "licenses",
        title: "Lizenzhinweise",
        keywords: "Lizenzen Drittanbieter Open Source",
      },
    ],
  },
  {
    tab: "Funktionen",
    title: "Ansichten und Werkzeuge",
    note: "Die Auswahl gilt für dieses Gerät. Daten und Designs bleiben beim Ausschalten erhalten.",
    rows: [
      {
        id: "galleryEnabled",
        title: "Fotogalerie",
        hint: "Zeigt „Fotos“ in der Seitenleiste.",
        keywords: "Bilder",
      },
      {
        id: "mapEnabled",
        title: "Fundstellenkarte",
        hint: "Öffne die Karte über die Seitenleiste oder direkt aus einer Stufe.",
        keywords:
          "Fundorterkennung Fundorte automatisch erkennen Position Koordinaten",
      },
      {
        id: "labelsEnabled",
        title: "Etiketten",
        hint: "Erstelle eigene Designs und drucke Etiketten für ausgewählte Stufen.",
        keywords: "Drucken Druck PDF Vorlage Design Beschriftung",
      },
      {
        id: "excelEnabled",
        title: "Liste als Excel",
        hint: "Zeigt die Export-Schaltfläche für Treffer und markierte Stufen.",
        keywords: "Auswahl xlsx Tabelle exportieren",
      },
    ],
  },
  {
    tab: "Funktionen",
    title: "Nachschlagen",
    rows: [
      {
        id: "mineralFacts",
        title: "Kenndaten anzeigen",
        hint: "Wähle die sichtbaren Mineralwerte für alle Stufen. Die Daten sind offline verfügbar.",
        keywords:
          "Mineral Eigenschaften Felder Wikidata Kristallformen 3D Diagramme " +
          Object.values(fieldLabels).join(" "),
      },
      {
        id: "atlas",
        title: "Links zum Mineralienatlas anzeigen",
        hint: "Erst beim Öffnen im Browser erhält mineralienatlas.de den Mineralnamen oder den gespeicherten Fundort-Link.",
        keywords: "Web Internet",
      },
      {
        id: "locationSuggestions",
        available: ({ mapEnabled }) => mapEnabled,
        title: "Fundorterkennung auf der Karte anbieten",
        hint: "Der lokale Abgleich mit Wikidata, GeoNames und OpenStreetMap startet auf Wunsch. Gespeicherte Positionen bleiben erhalten.",
        keywords: "Fundorte automatisch erkennen",
      },
    ],
  },
  {
    tab: "Fotos",
    title: "Fotoordner",
    rows: [
      {
        id: "chooseFolder",
        title: "Speicherort",
        hint: "Die Sammlung speichert nur den Dateipfad. Deine Fotos bleiben am ursprünglichen Ort.",
        keywords: "Ordner wählen ändern Bilder Verzeichnis Pfad Fotos zuordnen",
      },
      {
        id: "indexPhotos",
        title: "Automatische Zuordnung",
        hint: "Durchsucht auch Unterordner nach passenden Dateinamen und Stufennummern. Verknüpfungen zu fehlenden Dateien werden entfernt.",
        keywords:
          "Fotos zuordnen Fotoindex suchen Bilder verknüpfen aktualisieren",
      },
      {
        id: "saveUnassigned",
        available: ({ unassigned }) => unassigned > 0,
        title: "Fotos ohne Zuordnung",
        hint: "Speichere die offenen Fotos des letzten Suchlaufs als Excel-Liste.",
        keywords: "Offene Fotos exportieren xlsx",
      },
    ],
  },
  {
    tab: "Fotos",
    title: "Sichtbarkeit",
    rows: [
      {
        id: "showHidden",
        title: "Ausgeblendete Fotos anzeigen",
        hint: "Macht ausgeblendete Bilder auf diesem Gerät wieder sichtbar.",
        keywords: "einblenden versteckt",
      },
    ],
  },
  {
    tab: "Daten & Sicherung",
    title: "Sicherung",
    rows: [
      {
        id: "backup",
        title: "Sammlung sichern",
        hint: "Enthält alle Stufen, den Papierkorb, Fundorte und Fotopfade. Sichere die Fotodateien separat.",
        keywords: "Jetzt sichern Backup Sicherheitskopie SQLite Datenbank",
      },
      {
        id: "restore",
        title: "Sammlung wiederherstellen",
        hint: "Ersetzt die aktuelle Sammlung durch eine Sicherung. Vorher wird die bisherige Datenbank automatisch gesichert.",
        keywords: "Backup laden zurückspielen SQLite",
      },
    ],
  },
  {
    tab: "Daten & Sicherung",
    title: "Daten",
    rows: [
      {
        id: "import",
        available: ({ count }) => count === 0,
        title: "Sammlung importieren",
        hint: "Übernimm deine Stufen aus einer ODS-Tabelle in die leere Sammlung.",
        keywords: "ODS importieren LibreOffice",
      },
      {
        id: "export",
        available: ({ count }) => count > 0,
        title: "Excel-Export",
        hint: "Exportiert die gesamte Sammlung als Excel-Tabelle (.xlsx).",
        keywords: "Excel-Datei exportieren Datenbank Mineralien.sqlite",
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
  return groups
    .filter((group) => words.length || group.tab === tab)
    .map((group) => ({
      ...group,
      rows: group.rows.filter((row) => {
        if (row.available && !row.available(context)) return false;
        if (!words.length) return true;
        // „Sicherung“ soll keinen Excel-Export anbieten, auch wenn beide im selben Tab stehen.
        const area =
          group.tab.includes(group.title) && !query.includes("&")
            ? ""
            : group.tab;
        const text = normalize(
          [area, group.title, row.title, row.hint, row.keywords].join(" "),
        );
        return words.every((word) => text.includes(word));
      }),
    }))
    .filter((group) => group.rows.length > 0);
}
