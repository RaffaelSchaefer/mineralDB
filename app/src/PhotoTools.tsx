import { useEffect, useRef, useState } from "react";
import { Button } from "@fluentui/react-components";
import {
  ChevronLeft24Regular,
  ChevronRight24Regular,
  Dismiss24Regular,
  Eye20Regular,
  EyeOff20Regular,
  Star20Regular,
  Star20Filled,
} from "@fluentui/react-icons";
import { number, request, type Detail, type Notice } from "./api";
import { t } from "./i18n.ts";
import { Photo } from "./shared";
import "./photos.css";

type Picture = Detail["photos"][number];

export function PhotoActions({
  photo,
  notify,
  refresh,
}: {
  photo: Pick<Picture, "id" | "favorite" | "hidden">;
  notify: Notice;
  refresh: () => void;
}) {
  const [busy, setBusy] = useState(false);
  async function change(field: "favorite" | "hidden") {
    if (busy) return;
    setBusy(true);
    try {
      await request("setPhoto", { id: photo.id, [field]: !photo[field] });
      refresh();
      if (field === "hidden")
        notify(
          photo.hidden
            ? t("Foto wieder eingeblendet.", "Photo is visible again.")
            : t(
                "Foto ausgeblendet. Unter „Einstellungen → Fotos“ kannst du ausgeblendete Fotos anzeigen.",
                "Photo hidden. You can show hidden photos in Settings → Photos.",
              ),
        );
    } catch (e) {
      notify(String(e), true);
    } finally {
      setBusy(false);
    }
  }
  const favoriteLabel = photo.favorite
    ? t("Aus Favoriten entfernen", "Remove from favorites")
    : t("Als Favorit markieren", "Mark as favorite");
  const visibilityLabel = photo.hidden
    ? t("Foto einblenden", "Show photo")
    : t("Foto ausblenden", "Hide photo");
  return (
    <div className="photoActions">
      <Button
        appearance="subtle"
        disabled={busy}
        title={favoriteLabel}
        aria-label={favoriteLabel}
        aria-pressed={photo.favorite}
        icon={
          photo.favorite ? (
            <Star20Filled className="starred" />
          ) : (
            <Star20Regular />
          )
        }
        onClick={() => change("favorite")}
      />
      <Button
        appearance="subtle"
        disabled={busy}
        title={visibilityLabel}
        aria-label={visibilityLabel}
        icon={photo.hidden ? <Eye20Regular /> : <EyeOff20Regular />}
        onClick={() => change("hidden")}
      />
    </div>
  );
}

export function PhotoViewer({
  photos,
  initialId,
  title,
  close,
  open,
}: {
  photos: Picture[];
  initialId: number;
  title: string;
  close: (index: number) => void;
  open?: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [index, select] = useState(() =>
    Math.max(
      0,
      photos.findIndex((p) => p.id === initialId),
    ),
  );
  const active = photos[index];
  useEffect(() => {
    const element = dialog.current!;
    element.showModal();
    return () => element.close();
  }, []);
  return (
    <dialog
      className="photoViewer"
      aria-label={t("Großansicht – ", "Photo viewer – ") + title}
      ref={dialog}
      onCancel={() => close(index)}
      onKeyDown={(e) => {
        if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
          e.preventDefault();
          select((i) =>
            Math.max(
              0,
              Math.min(photos.length - 1, i + (e.key === "ArrowLeft" ? -1 : 1)),
            ),
          );
        }
      }}
    >
      <button
        className="plain viewerBackdrop"
        aria-label={t("Großansicht schließen", "Close photo viewer")}
        onClick={() => close(index)}
      >
        <Dismiss24Regular />
      </button>
      <div className="viewerImage">
        <Photo key={active.id} id={active.id} alt={title} />
      </div>
      {photos.length > 1 && (
        <>
          <button
            className="plain viewerPrev"
            aria-label={t("Vorheriges Foto", "Previous photo")}
            disabled={index === 0}
            onClick={() => select(index - 1)}
          >
            <ChevronLeft24Regular />
          </button>
          <button
            className="plain viewerNext"
            aria-label={t("Nächstes Foto", "Next photo")}
            disabled={index === photos.length - 1}
            onClick={() => select(index + 1)}
          >
            <ChevronRight24Regular />
          </button>
        </>
      )}
      <div className="viewerCaption" aria-live="polite">
        {active.favorite && (
          <Star20Filled
            className="starred"
            aria-label={t("Favorit", "Favorite")}
          />
        )}
        <strong>{title}</strong>
        {active.hidden && <span>{t("Ausgeblendet", "Hidden")}</span>}
        {photos.length > 1 && (
          <span>
            {number(index + 1)} {t("von", "of")} {number(photos.length)}
          </span>
        )}
        {open && (
          <Button size="small" onClick={open}>
            {t("Stufe öffnen", "Open specimen")}
          </Button>
        )}
      </div>
    </dialog>
  );
}
