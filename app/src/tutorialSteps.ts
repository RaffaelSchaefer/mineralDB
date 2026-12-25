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
    title: count ? "Eine Stufe anlegen" : "Deine erste Stufe",
    text: count
      ? "Mit „Neue Stufe“ erfasst du einen Fund. Zum Speichern reicht der Mineralname. Nummer, Fundort und Fotos kannst du später ergänzen."
      : "Für „Neue Stufe“ reicht ein Mineralname wie Quarz. Eine Tabelle kannst du nur importieren, solange die Sammlung leer ist.",
  };
  const search = {
    target: "search",
    title: "Stufen finden",
    text: "Suche nach Nummer, Mineral oder Fundort. Mit „Filter hinzufügen“ grenzt du die Treffer ein. Ein Klick auf eine Zeile öffnet die Stufe.",
  };
  const steps: Step[] = count ? [search, add] : [add, search];
  if (prefs.excelEnabled)
    steps.push({
      target: "excel",
      title: "Liste exportieren",
      text: "„Treffer als Excel“ speichert die aktuelle Liste. Markiere einzelne Stufen über die Kästchen, um mit „Auswahl als Excel“ nur diese zu exportieren.",
    });
  if (prefs.labelsEnabled)
    steps.push({
      target: "labels",
      title: "Stufen für Etiketten wählen",
      text: "Markiere Stufen oder grenze die Treffer ein. „Etiketten“ übernimmt sie in Listenreihenfolge. Zeigt die Liste alle Stufen und ist keine markiert, bleibt der Druckauftrag bei 0.",
    });
  if (prefs.galleryEnabled)
    steps.push({
      target: "Fotos",
      title: photos ? "Fotos ansehen" : "Fotos hinzufügen",
      text: photos
        ? "Unter „Fotos“ siehst du alle Stufen mit Bildern. Klicke auf ein Foto für die Großansicht oder auf den Namen, um die Stufe zu öffnen."
        : "Öffne eine Stufe und wähle „Foto hinzufügen“. Unter „Fotos“ siehst du dann alle Stufen mit verknüpften Bildern.",
      position: "right",
    });
  if (prefs.mapEnabled)
    steps.push({
      target: "Fundstellenkarte",
      title: "Fundort markieren",
      text: "Wähle auf der Fundstellenkarte einen Fundort und klicke auf die passende Stelle. „Position speichern“ übernimmt die Koordinaten für alle Stufen dieses Fundorts.",
      position: "right",
    });
  if (prefs.labelsEnabled)
    steps.push({
      target: "Etiketten",
      title: "Gestalten und drucken",
      text: "Passe unter „Designs“ eine Vorlage an. Das „?“ im Editor erklärt die Bedienung. Im Druckauftrag kannst du Größen mischen und Abstände einstellen. Drucke mit 100 %, damit die Maße stimmen.",
      position: "right",
    });
  steps.push({
    target: "Einstellungen",
    title: count ? "Deine Sammlung sichern" : "Sicherung öffnen",
    text: count
      ? "Die Suche findet Einstellungen in allen Bereichen. Unter „Funktionen“ passt du die Seitenleiste an. „Daten & Sicherung“ sichert Stufen, Fundorte und Fotopfade. Sichere die Fotos separat."
      : "Die Suche findet Einstellungen in allen Bereichen. Unter „Daten & Sicherung“ kannst du eine Sammlung wiederherstellen. Unter „Allgemein“ startest du das Tutorial erneut.",
    position: "right",
  });
  return steps;
}
