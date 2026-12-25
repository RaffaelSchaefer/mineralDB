import { useLayoutEffect, useRef, useState } from "react";
import {
  Button,
  Popover,
  PopoverSurface,
  PopoverTrigger,
} from "@fluentui/react-components";
import {
  EyeOff16Regular,
  ImageAdd20Regular,
  ImageRegular,
  LinkDismiss20Regular,
  MoreHorizontal20Regular,
  Star16Filled,
  ZoomIn20Regular,
} from "@fluentui/react-icons";
import { pickPhotos, request, safeName, type Detail, type Notice } from "./api";
import { t } from "./i18n.ts";
import { PhotoActions, PhotoViewer } from "./PhotoTools";
import { Confirm, Photo } from "./shared";

export function SpecimenPhotos({
  data,
  title,
  notify,
  refresh,
}: {
  data: Detail;
  title: string;
  notify: Notice;
  refresh: () => void;
}) {
  const { photos } = data;
  // Der Pfad bleibt beim Umsortieren der Favoriten stabil und ist auch
  // für ein neu verknüpftes Bild schon vor dem Nachladen bekannt.
  const [selected, select] = useState(photos[0]?.path);
  const index = Math.max(
    0,
    photos.findIndex((p) => p.path === selected),
  );
  const active = photos[index];
  const [zoom, setZoom] = useState(false);
  const [remove, setRemove] = useState(false);
  const [options, setOptions] = useState(false);
  const strip = useRef<HTMLFieldSetElement>(null);
  useLayoutEffect(() => {
    const rail = strip.current;
    const item = rail?.children[index];
    if (!rail || !item) return;
    const bounds = rail.getBoundingClientRect();
    const rect = item.getBoundingClientRect();
    if (rect.left < bounds.left) rail.scrollLeft += rect.left - bounds.left;
    else if (rect.right > bounds.right)
      rail.scrollLeft += rect.right - bounds.right;
  }, [index, photos.length]);

  async function add() {
    try {
      const paths = await pickPhotos();
      if (!paths.length) return;
      await request("save", {
        id: data.id,
        fields: data.fields,
        paths,
        confirmed: false,
      });
      select(paths[0]);
      refresh();
    } catch (e) {
      notify(String(e), true);
    }
  }

  async function unlink() {
    setRemove(false);
    try {
      await request("unlink", { id: active.id });
      select((photos[index + 1] ?? photos[index - 1])?.path);
      refresh();
    } catch (e) {
      notify(String(e), true);
    }
  }

  const addLabel = t("Foto hinzufügen", "Add photo");
  const addButton = (
    <Button
      icon={<ImageAdd20Regular />}
      onClick={add}
      aria-label={addLabel}
      title={addLabel}
      className="addPhoto"
    >
      <span>{addLabel}</span>
    </Button>
  );
  if (!active)
    return (
      <div className="hero">
        <div className="empty">
          <ImageRegular />
          <h2>{t("Kein Foto sichtbar", "No photo visible")}</h2>
          {data.reference && (
            <p>
              {t(
                "Zu dieser Stufe gibt es einen Fotoverweis aus der Tabelle.",
                "The spreadsheet contains a photo reference for this specimen.",
              )}
            </p>
          )}
          {addButton}
        </div>
      </div>
    );

  const name = safeName(active.path) ?? title;
  return (
    <div className="specimenPhotos">
      <div className="hero">
        <button
          className="plain enlarge"
          aria-label={t("Foto vergrößern", "Enlarge photo")}
          onClick={() => setZoom(true)}
        >
          <Photo key={active.id} id={active.id} alt={title} />
          <span className="zoomHint">
            <ZoomIn20Regular />
          </span>
        </button>
      </div>
      {photos.length > 1 && (
        <fieldset
          className="thumbs"
          aria-label={t("Foto auswählen", "Select photo")}
          ref={strip}
        >
          {photos.map((p, i) => (
            <button
              key={p.id}
              title={safeName(p.path)}
              className="plain thumb"
              tabIndex={i === index ? 0 : -1}
              aria-pressed={i === index}
              aria-label={t(
                `Foto ${i + 1} von ${photos.length} auswählen`,
                `Select photo ${i + 1} of ${photos.length}`,
              )}
              onClick={(event) => {
                // In WebKit bleibt der Fokus sonst außerhalb der Bildleiste.
                // Die nächste Pfeiltaste würde die ganze Stufe wechseln.
                event.currentTarget.focus({ preventScroll: true });
                select(p.path);
              }}
              onKeyDown={(e) => {
                if (
                  e.altKey ||
                  (e.key !== "ArrowLeft" && e.key !== "ArrowRight")
                )
                  return;
                e.preventDefault();
                const next = i + (e.key === "ArrowRight" ? 1 : -1);
                if (!photos[next]) return;
                select(photos[next].path);
                (strip.current?.children[next] as HTMLButtonElement)?.focus();
              }}
            >
              <Photo id={p.id} thumb alt={safeName(p.path) ?? title} />
              {(p.favorite || p.hidden) && (
                <span className="photoMarks">
                  {p.favorite && (
                    <Star16Filled
                      className="starred"
                      aria-label={t("Favorit", "Favorite")}
                    />
                  )}
                  {p.hidden && (
                    <EyeOff16Regular aria-label={t("Ausgeblendet", "Hidden")} />
                  )}
                </span>
              )}
            </button>
          ))}
        </fieldset>
      )}
      <div className="photoBar">
        <div className="photoCaption" aria-live="polite">
          <span title={active.path}>{name}</span>
          <small>
            {t(
              `Foto ${index + 1} von ${photos.length}`,
              `Photo ${index + 1} of ${photos.length}`,
            )}
            {active.hidden && t(" · Ausgeblendet", " · Hidden")}
          </small>
        </div>
        <div className="photoCommands">
          <PhotoActions photo={active} refresh={refresh} notify={notify} />
          <Popover
            positioning="below-end"
            closeOnScroll
            open={options}
            onOpenChange={(_, d) => setOptions(d.open)}
          >
            <PopoverTrigger disableButtonEnhancement>
              <Button
                icon={<MoreHorizontal20Regular />}
                appearance="subtle"
                title={t("Dateipfad und Verknüpfung", "File path and link")}
                aria-label={t(
                  "Dateipfad und Verknüpfung",
                  "File path and link",
                )}
              />
            </PopoverTrigger>
            <PopoverSurface
              className="photoInfo"
              aria-label={t("Fotodatei", "Photo file")}
            >
              <strong>{t("Dateipfad", "File path")}</strong>
              <p>{active.path}</p>
              <Button
                icon={<LinkDismiss20Regular />}
                onClick={() => {
                  setOptions(false);
                  setRemove(true);
                }}
              >
                {t("Verknüpfung entfernen …", "Unlink photo …")}
              </Button>
            </PopoverSurface>
          </Popover>
        </div>
        {addButton}
      </div>
      {zoom && (
        <PhotoViewer
          photos={photos}
          initialId={active.id}
          title={title}
          close={(i) => {
            select(photos[i].path);
            setZoom(false);
          }}
        />
      )}
      {remove && (
        <Confirm
          title={t("Verknüpfung entfernen?", "Unlink photo?")}
          text={t(
            `„${name}“ wird von dieser Stufe gelöst. Die Fotodatei bleibt auf dem Rechner.`,
            `“${name}” will be unlinked from this specimen. The photo file will stay on your computer.`,
          )}
          action={t("Verknüpfung entfernen", "Unlink photo")}
          cancel={() => setRemove(false)}
          accept={unlink}
        />
      )}
    </div>
  );
}
