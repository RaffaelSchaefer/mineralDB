import { useEffect, useRef, type ReactNode } from "react";
import { Button } from "@fluentui/react-components";
import {
  ChevronLeft20Regular,
  ChevronRight20Regular,
} from "@fluentui/react-icons";
import { number } from "../api";
import type { Specimen, Mark } from "./design";
import { pt } from "./design";

export const sample: Specimen = {
  code: "M-2043",
  mineral: "Fluorit",
  companions: "Baryt",
  place: "Grube Clara, Oberwolfach, Schwarzwald",
  country: "Deutschland",
  form: "Würfel",
  year: "2018",
  formula: "CaF₂",
};

export function TinyText({ labels }: { labels: { marks: Mark[] }[] }) {
  const size = labels.reduce(
    (lowest, label) =>
      label.marks.reduce(
        (n, mark) => (mark.kind === "text" ? Math.min(n, mark.size * pt) : n),
        lowest,
      ),
    Infinity,
  );
  return size < 4 ? (
    <output
      className="labelTiny"
      title="Vergrößere das Feld oder das Etikett, wenn der Text beim Probedruck schwer zu lesen ist."
    >
      Kleine Schrift ·{" "}
      {size.toLocaleString("de-DE", { maximumFractionDigits: 1 })} pt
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
        aria-label="Zurückblättern"
        onClick={() => go(page - 1)}
      />
      <span>
        {label} {number(page + 1)} von {number(count)}
      </span>
      <Button
        size="small"
        appearance="subtle"
        icon={<ChevronRight20Regular />}
        disabled={page >= count - 1}
        aria-label="Weiterblättern"
        onClick={() => go(page + 1)}
      />
    </div>
  );
}
