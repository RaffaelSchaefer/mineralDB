import { t } from "../i18n.ts";
import { useEffect, useRef, type ReactNode } from "react";
import { Button } from "@fluentui/react-components";
import {
  ChevronLeft20Regular,
  ChevronRight20Regular,
} from "@fluentui/react-icons";
import { number } from "../api";
import type { Specimen } from "./design";
import { smallMarks, type Drawing } from "./preflight";

export const sample = (): Specimen => ({
  code: "M-2043",
  mineral: t("Fluorit", "Fluorite"),
  companions: t("Baryt", "Barite"),
  place: t(
    "Grube Clara, Oberwolfach, Schwarzwald",
    "Clara Mine, Oberwolfach, Black Forest",
  ),
  country: t("Deutschland", "Germany"),
  form: t("Würfel", "Cube"),
  year: "2018",
  formula: "CaF₂",
  provenance: "",
  system: t("kubisch", "cubic"),
  strunz: "3.AB.25",
  lapis: "III/A.08-010",
});

export function TinyText({ labels }: { labels: Drawing[] }) {
  const reasons = smallMarks(labels);
  return reasons.length ? (
    <output
      className="labelTiny"
      title={t(
        "Prüfe die Lesbarkeit beim Probedruck oder vergrößere das Feld.",
        "Check readability on a test print or enlarge the field.",
      )}
    >
      {reasons.join(" · ")}
    </output>
  ) : null;
}
export function Modal({
  className = "confirm",
  label,
  children,
  close,
}: {
  className?: string;
  label: string;
  children: ReactNode;
  close: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    dialog.querySelector("input")?.select();
    return () => dialog.close();
  }, []);
  return (
    <dialog
      className={className}
      aria-label={label}
      ref={ref}
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
    >
      {children}
    </dialog>
  );
}

export const pagesText = (n: number) =>
  number(n) + (n === 1 ? t(" Blatt", " sheet") : t(" Blätter", " sheets"));

export function Pager({
  page,
  count,
  label,
  go,
}: {
  page: number;
  count: number;
  label: string;
  go: (n: number) => void;
}) {
  return (
    <div className="labelPager">
      <Button
        size="small"
        appearance="subtle"
        icon={<ChevronLeft20Regular />}
        disabled={page <= 0}
        aria-label={t("Zurückblättern", "Previous page")}
        onClick={() => go(page - 1)}
      />
      <span>
        {label} {number(page + 1)} {t("von", "of")} {number(count)}
      </span>
      <Button
        size="small"
        appearance="subtle"
        icon={<ChevronRight20Regular />}
        disabled={page >= count - 1}
        aria-label={t("Weiterblättern", "Next page")}
        onClick={() => go(page + 1)}
      />
    </div>
  );
}
