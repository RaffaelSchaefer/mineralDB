import { t } from "./i18n";
import { useLayoutEffect, useRef, useState } from "react";
import { Button } from "@fluentui/react-components";
import { ArrowRight16Regular, Checkmark16Regular } from "@fluentui/react-icons";
import type { Meta, Prefs } from "./api";
import { tutorialSteps } from "./tutorialSteps";
import "./tutorial.css";

export default function Tutorial({
  meta,
  prefs,
  close,
  add,
}: {
  meta: Meta;
  prefs: Prefs;
  close: () => void;
  add: () => void;
}) {
  const [index, setIndex] = useState(0);
  const tour = tutorialSteps(meta, prefs);
  const step = tour[index];
  const last = index === tour.length - 1;
  const offerEntry = last && !meta.count;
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
    const tip = el.querySelector<HTMLElement>(".tutorial-tip")!;
    function position() {
      const { left, top, width, height, bottom } =
        target.getBoundingClientRect();
      Object.assign(el.style, {
        left: `${left}px`,
        top: `${top}px`,
        width: `${width}px`,
        height: `${height}px`,
      });
      // Am Fensterende nur den Hinweis verschieben. Der Pfeil bleibt
      // am hervorgehobenen Button, auch nach einem Umbruch der Kopfzeile.
      const offset = Math.min(
        0,
        (step.position
          ? innerHeight - top - tip.offsetHeight
          : innerWidth - left - tip.offsetWidth) - 12,
      );
      const center = Math.min(48, (step.position ? height : width) / 2);
      el.style.setProperty("--tip-offset", `${offset}px`);
      el.style.setProperty("--tip-arrow", `${center - offset - 7}px`);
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
    observer.observe(tip);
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
              {index + 1} {t("von", "of")} {tour.length}
            </span>
          </div>
          <p id="tutorial-text">{step.text}</p>
        </div>
        <div className="tools">
          {(!last || offerEntry) && (
            <Button
              className="tutorial-skip"
              appearance="subtle"
              onClick={close}
            >
              {offerEntry ? t("Beenden", "Finish") : t("Überspringen", "Skip")}
            </Button>
          )}
          {index > 0 && (
            <Button onClick={() => setIndex(index - 1)}>
              {t("Zurück", "Back")}
            </Button>
          )}
          <Button
            ref={next}
            appearance="primary"
            icon={
              offerEntry ? undefined : last ? (
                <Checkmark16Regular />
              ) : (
                <ArrowRight16Regular />
              )
            }
            iconPosition="after"
            onClick={
              offerEntry ? add : last ? close : () => setIndex(index + 1)
            }
          >
            {offerEntry
              ? t("Erste Stufe anlegen", "Add first specimen")
              : last
                ? t("Fertig", "Done")
                : t("Weiter", "Next")}
          </Button>
        </div>
      </div>
    </dialog>
  );
}
