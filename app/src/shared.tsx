import { useEffect, useState, useRef } from "react";
import { Button, Spinner } from "@fluentui/react-components";
import { ChevronRight16Regular, ImageOffRegular } from "@fluentui/react-icons";
import { invoke } from "@tauri-apps/api/core";
import { request, type Notice, type Row } from "./api";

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
          Abbrechen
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
      .then((bytes) => {
        if (!active) return;
        url = URL.createObjectURL(new Blob([bytes], { type: "image/jpeg" }));
        set(url);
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
      Foto nicht erreichbar
    </div>
  );
}
export async function exportCsv(ids: number[], notify: Notice) {
  try {
    const file = await request<string | null>("export", { ids });
    if (file) notify("CSV gespeichert in " + file);
  } catch (e) {
    notify(String(e), true);
  }
}
export async function printLabels(ids: number[], notify: Notice) {
  if (ids.length > 200) {
    notify("Bitte höchstens 200 Stufen für einen Druck auswählen.", true);
    return;
  }
  try {
    const rows = await request<Row[]>("rows", { ids });
    const labels = document.createElement("section");
    labels.id = "labels";
    for (const row of rows) {
      const label = document.createElement("article");
      for (const field of [row.mineral, row.place, row.code]) {
        const line = document.createElement("div");
        line.textContent = field;
        label.append(line);
      }
      labels.append(label);
    }
    document.getElementById("labels")?.remove();
    document.body.append(labels);
    window.print();
  } catch (e) {
    notify(String(e), true);
  }
}
