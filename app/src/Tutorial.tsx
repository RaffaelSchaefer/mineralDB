import { useLayoutEffect, useRef, useState } from "react";
import { Button } from "@fluentui/react-components";
import { ArrowRight16Regular, Checkmark16Regular } from "@fluentui/react-icons";
import type { Meta } from "./api";
import "./tutorial.css";

type Step = {
  target: string;
  title: string;
  text: string;
  position?: "right" | "right-end";
};

function steps({ count, photos }: Meta): Step[] {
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
  return [
    ...(count ? [search, add] : [add, search]),
    {
      target: "Fotos",
      title: photos ? "Fotos ansehen" : "Fotos hinzufügen",
      text: photos
        ? "Unter „Fotos“ siehst du alle Stufen mit Bildern. Klicke auf ein Foto für die Großansicht oder auf den Namen, um die Stufe zu öffnen."
        : "Öffne eine Stufe und wähle „Foto hinzufügen“. Unter „Fotos“ siehst du dann alle Stufen mit verknüpften Bildern.",
      position: "right",
    },
    {
      target: "Fundstellenkarte",
      title: "Fundort markieren",
      text: "Wähle auf der Fundstellenkarte einen Fundort und klicke auf die passende Stelle. „Position speichern“ übernimmt die Koordinaten für alle Stufen dieses Fundorts.",
      position: "right",
    },
    {
      target: "Einstellungen",
      title: count ? "Deine Sammlung sichern" : "Sicherung öffnen",
      text: count
        ? "In den Einstellungen speicherst du mit „Jetzt sichern“ alle Stufen, Fundorte und Fotopfade. Sichere die Fotodateien separat."
        : "Schon eine Sicherung vorhanden? Öffne sie in den Einstellungen mit „Wiederherstellen“. Hier kannst du auch das Tutorial erneut starten.",
      position: "right-end",
    },
  ];
}

export default function Tutorial({
  meta,
  close,
}: {
  meta: Meta;
  close: () => void;
}) {
  const [index, setIndex] = useState(0);
  const tour = steps(meta);
  const step = tour[index];
  const last = index === tour.length - 1;
  const dialog = useRef<HTMLDialogElement>(null);
  const next = useRef<HTMLButtonElement>(null);

  useLayoutEffect(() => {
    const el = dialog.current!;
    el.showModal();
    return () => {
      el.close();
      // Die Schaltfläche aus der Einrichtung ist jetzt nicht mehr vorhanden.
      const start = meta.count ? "#search" : '[data-tutorial="add"]';
      document.querySelector<HTMLElement>(start)?.focus();
    };
  }, [meta.count]);

  useLayoutEffect(() => {
    const el = dialog.current!;
    const target = document.querySelector(`[data-tutorial="${step.target}"]`)!;
    function position() {
      const { left, top, width, height, bottom } =
        target.getBoundingClientRect();
      Object.assign(el.style, {
        left: `${left}px`,
        top: `${top}px`,
        width: `${width}px`,
        height: `${height}px`,
      });
      el.classList.toggle(
        "above",
        !step.position && top > innerHeight - bottom,
      );
    }
    position();
    next.current?.focus();
    // Bei schmalen Fenstern klappt die Navigation ein oder die Kopfzeile bricht um.
    const observer = new ResizeObserver(position);
    observer.observe(target);
    for (const part of document.querySelectorAll(
      ".collection, .collectionTitle",
    ))
      observer.observe(part);
    return () => observer.disconnect();
  }, [step.target, step.position]);

  return (
    <dialog
      ref={dialog}
      className="tutorial"
      data-position={step.position}
      aria-labelledby="tutorial-title"
      aria-describedby="tutorial-progress tutorial-text"
      onCancel={close}
    >
      <div className="tutorial-tip">
        <div aria-live="polite" aria-atomic="true">
          <div className="tutorial-heading">
            <h2 id="tutorial-title">{step.title}</h2>
            <span id="tutorial-progress">
              Tutorial · {index + 1} von {tour.length}
            </span>
          </div>
          <p id="tutorial-text">{step.text}</p>
        </div>
        <div className="tools">
          {!last && (
            <Button
              className="tutorial-skip"
              appearance="subtle"
              onClick={close}
            >
              Überspringen
            </Button>
          )}
          {index > 0 && (
            <Button onClick={() => setIndex(index - 1)}>Zurück</Button>
          )}
          <Button
            ref={next}
            appearance="primary"
            icon={last ? <Checkmark16Regular /> : <ArrowRight16Regular />}
            iconPosition="after"
            onClick={() => (last ? close() : setIndex(index + 1))}
          >
            {last ? "Fertig" : "Weiter"}
          </Button>
        </div>
      </div>
    </dialog>
  );
}
