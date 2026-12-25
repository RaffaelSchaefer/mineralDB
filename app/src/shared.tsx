import { t } from "./i18n";
import { acquisitionKind } from "./search";
import { useEffect, useState, useRef, type ReactNode } from "react";
import {
  Button,
  Popover,
  PopoverSurface,
  PopoverTrigger,
  Spinner,
} from "@fluentui/react-components";
import {
  ChevronRight16Regular,
  ImageOffRegular,
  MoreHorizontal20Regular,
} from "@fluentui/react-icons";
import { invoke } from "@tauri-apps/api/core";
import { amount, number, request, type Fields, type Notice } from "./api";
import { highlight, type Highlights } from "./Highlight";

export function Crumb({
  parent,
  title,
  back,
}: {
  parent: string;
  title: string;
  back: () => void;
}) {
  return (
    <div className="crumb">
      <button className="plain" onClick={back}>
        {parent}
      </button>
      <ChevronRight16Regular />
      <strong>{title}</strong>
    </div>
  );
}
export function Facts({ entries }: { entries: Record<string, ReactNode> }) {
  return (
    <dl>
      {Object.entries(entries)
        .filter(([, v]) => v)
        .map(([k, v]) => (
          <div key={k}>
            <dt>{k}</dt>
            <dd>{v}</dd>
          </div>
        ))}
    </dl>
  );
}
// Erwerb und Wert liegen nie offen, sondern erst nach Klick auf „…“.
export function Acquisition({
  fields: f,
  highlights,
  convert,
}: {
  fields: Pick<Fields, "kind" | "source" | "year" | "cents" | "currency"> &
    Partial<Pick<Fields, "price">>;
  highlights: Highlights;
  convert?: boolean;
}) {
  const kind = acquisitionKind(f.kind);
  const hits = highlights.acquisition(f.kind, f.source, f.year);
  return (
    <Popover positioning="below-end" closeOnScroll>
      <PopoverTrigger disableButtonEnhancement>
        <Button
          appearance="subtle"
          title={t("Erwerb und Wert", "Acquisition and value")}
          aria-label={t("Erwerb und Wert", "Acquisition and value")}
          icon={<MoreHorizontal20Regular />}
        />
      </PopoverTrigger>
      <PopoverSurface
        className="acquisition"
        aria-label={t("Erwerb und Wert", "Acquisition and value")}
        tabIndex={-1}
      >
        <h2>{t("Erwerb und Wert", "Acquisition and value")}</h2>
        <Facts
          entries={{
            [t("Erwerb", "Acquisition")]:
              highlight(
                kind,
                kind === f.kind || !hits.kind.length
                  ? hits.kind
                  : [[0, kind.length]],
              ) || t("Keine Angabe", "Not specified"),
            [t("Quelle", "Source")]: highlight(f.source, hits.source),
            [t("Jahr", "Year")]: highlight(f.year, hits.year),
            [t("Preis", "Price")]: f.price,
            [t("Wert", "Value")]: amount(f, convert),
          }}
        />
      </PopoverSurface>
    </Popover>
  );
}
export function Confirm({
  title,
  text,
  action,
  accept,
  cancel,
}: {
  title: string;
  text: string;
  action: string;
  accept: () => void;
  cancel: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const el = dialog.current!;
    el.showModal();
    return () => el.close();
  }, []);
  return (
    <dialog
      className="confirm"
      ref={dialog}
      aria-labelledby="confirm-title"
      aria-describedby="confirm-text"
      onCancel={cancel}
    >
      <h2 id="confirm-title">{title}</h2>
      <p id="confirm-text">{text}</p>
      <div className="tools">
        <Button type="button" onClick={cancel}>
          {t("Abbrechen", "Cancel")}
        </Button>
        <Button type="button" appearance="primary" onClick={accept}>
          {action}
        </Button>
      </div>
    </dialog>
  );
}
// Full-resolution originals can occupy hundreds of MB while being decoded.
// Skip requests for rows that have already scrolled out of view.
const waiting: Array<() => void> = [];
let decoding = 0;
function loadPhoto(
  id: number,
  thumb: boolean,
  active: () => boolean,
): Promise<ArrayBuffer> {
  return new Promise((resolve, reject) => {
    const start = () => {
      if (!active()) {
        next();
        return;
      }
      decoding++;
      invoke<ArrayBuffer>("photo", { id, thumb })
        .then(resolve, reject)
        .finally(() => {
          decoding--;
          next();
        });
    };
    function next() {
      waiting.shift()?.();
    }
    if (decoding < 2) start();
    else waiting.push(start);
  });
}

export function Photo({
  id,
  thumb = false,
  alt,
}: {
  id: number;
  thumb?: boolean;
  alt: string;
}) {
  const [src, set] = useState<string>();
  useEffect(() => {
    let active = true,
      url = "";
    loadPhoto(id, thumb, () => active)
      .then(async (bytes) => {
        if (!active) return;
        // Beim schnellen Blättern kann die Stufe schon geschlossen sein,
        // während WebKit die Bilddaten noch liest.
        const image = new Image();
        image.src = URL.createObjectURL(
          new Blob([bytes], { type: "image/jpeg" }),
        );
        try {
          await image.decode();
          if (active) {
            url = image.src;
            set(url);
          }
        } finally {
          if (!url) URL.revokeObjectURL(image.src);
        }
      })
      .catch(() => {
        if (active) set("");
      });
    return () => {
      active = false;
      if (url) URL.revokeObjectURL(url);
    };
  }, [id, thumb]);
  return src === undefined ? (
    <Spinner size="small" />
  ) : src ? (
    <img alt={alt} src={src} />
  ) : (
    <div className="empty">
      <ImageOffRegular />
      {t("Foto nicht erreichbar", "Photo unavailable")}
    </div>
  );
}
export async function exportXlsx(ids: number[], notify: Notice) {
  try {
    const file = await request<string | null>("export", { ids });
    if (file)
      notify(
        t(
          `${number(ids.length)} ${ids.length === 1 ? "Stufe" : "Stufen"} als Excel-Datei gespeichert in ${file}`,
          `Saved ${number(ids.length)} ${ids.length === 1 ? "specimen" : "specimens"} to ${file}`,
        ),
      );
  } catch (e) {
    notify(String(e), true);
  }
}
