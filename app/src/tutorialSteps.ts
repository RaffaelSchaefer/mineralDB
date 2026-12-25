import { t } from "./i18n.ts";
import type { Features, Meta } from "./api";

type Step = {
  target: string;
  title: string;
  text: string;
  position?: "right";
};

export function tutorialSteps(
  { count, photos }: Meta,
  prefs: Features,
): Step[] {
  const add = {
    target: "add",
    title: count
      ? t("Eine Stufe anlegen", "Add a specimen")
      : t("Deine erste Stufe", "Your first specimen"),
    text: count
      ? t(
          "Mit „Neue Stufe“ erfasst du einen Fund. Zum Speichern reicht der Mineralname. Nummer, Fundort und Fotos kannst du später ergänzen.",
          "Select “New specimen” to record a find. You only need the mineral name to save it. You can add a number, locality and photos later.",
        )
      : t(
          "Für „Neue Stufe“ reicht ein Mineralname wie Quarz. Eine Tabelle kannst du nur importieren, solange die Sammlung leer ist.",
          "Select “New specimen” and enter a mineral name such as Quartz. You can only import a spreadsheet while the collection is empty.",
        ),
  };
  const search = {
    target: "search",
    title: t("Stufen finden", "Find specimens"),
    text: t(
      "Suche nach Nummer, Mineral oder Fundort. Mit „Filter hinzufügen“ grenzt du die Treffer ein. Ein Klick auf eine Zeile öffnet die Stufe.",
      "Search by number, mineral or locality. Use “Add filter” to narrow the results. Click a row to open the specimen.",
    ),
  };
  const steps: Step[] = count ? [search, add] : [add, search];
  if (prefs.excelEnabled)
    steps.push({
      target: "excel",
      title: t("Liste exportieren", "Export the list"),
      text: t(
        "„Treffer als Excel“ speichert die aktuelle Liste. Markiere einzelne Stufen über die Kästchen, um mit „Auswahl als Excel“ nur diese zu exportieren.",
        "“Results to Excel” saves the current list. Use the checkboxes to select specimens, then choose “Selection to Excel” to export just those entries.",
      ),
    });
  if (prefs.labelsEnabled)
    steps.push({
      target: "labels",
      title: t("Stufen für Etiketten wählen", "Choose specimens for labels"),
      text: t(
        "Markiere Stufen oder grenze die Treffer ein. „Etiketten“ übernimmt sie in Listenreihenfolge. Zeigt die Liste alle Stufen und ist keine markiert, bleibt der Druckauftrag bei 0.",
        "Select specimens or narrow your results. “Labels” keeps the list order. When all specimens are listed and none are selected, the print job stays empty.",
      ),
    });
  if (prefs.galleryEnabled)
    steps.push({
      target: "Fotos",
      title: photos
        ? t("Fotos ansehen", "View photos")
        : t("Fotos hinzufügen", "Add photos"),
      text: photos
        ? t(
            "Unter „Fotos“ siehst du alle Stufen mit Bildern. Klicke auf ein Foto für die Großansicht oder auf den Namen, um die Stufe zu öffnen.",
            "Photos shows all specimens with images. Click a photo to enlarge it or the name to open the specimen.",
          )
        : t(
            "Öffne eine Stufe und wähle „Foto hinzufügen“. Unter „Fotos“ siehst du dann alle Stufen mit verknüpften Bildern.",
            "Open a specimen and choose “Add photo”. Photos shows all specimens with linked images.",
          ),
      position: "right",
    });
  if (prefs.mapEnabled)
    steps.push({
      target: "Fundstellenkarte",
      title: t("Fundort markieren", "Mark a locality"),
      text: t(
        "Wähle auf der Fundstellenkarte einen Fundort und klicke auf die passende Stelle. „Position speichern“ übernimmt die Koordinaten für alle Stufen dieses Fundorts.",
        "Choose a locality on the map and click its position. “Save position” applies the coordinates to all specimens from that locality.",
      ),
      position: "right",
    });
  if (prefs.labelsEnabled)
    steps.push({
      target: "Etiketten",
      title: t("Gestalten und drucken", "Design and print"),
      text: t(
        "Passe unter „Designs“ eine Vorlage an. Das „?“ im Editor erklärt die Bedienung. Im Druckauftrag kannst du Größen mischen und Abstände einstellen. Drucke mit 100 %, damit die Maße stimmen.",
        "Customize a template in Designs. The “?” in the editor explains the controls. Mix sizes and set spacing in the print job. Print at 100% for accurate dimensions.",
      ),
      position: "right",
    });
  steps.push({
    target: "Einstellungen",
    title: count
      ? t("Deine Sammlung sichern", "Back up your collection")
      : t("Sicherung öffnen", "Open a backup"),
    text: count
      ? t(
          "Die Suche findet Einstellungen in allen Bereichen. Unter „Funktionen“ passt du die Seitenleiste an. „Daten & Sicherung“ sichert Stufen, Fundorte und Fotopfade. Sichere die Fotos separat.",
          "Search across all settings. Customize the sidebar in Features. Data & backup saves specimens, localities and photo paths. Back up photo files separately.",
        )
      : t(
          "Die Suche findet Einstellungen in allen Bereichen. Unter „Daten & Sicherung“ kannst du eine Sammlung wiederherstellen. Unter „Allgemein“ startest du das Tutorial erneut.",
          "Search across all settings. Restore a collection in Data & backup. Start this tutorial again in General.",
        ),
    position: "right",
  });
  return steps;
}
