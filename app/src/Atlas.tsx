import { t } from "./i18n.ts";
import { useLayoutEffect, useRef, useState } from "react";
import { Button, Field, Input, Link } from "@fluentui/react-components";
import {
  LinkAdd16Regular,
  LinkDismiss16Regular,
  LinkEdit16Regular,
  Open16Regular,
} from "@fluentui/react-icons";
import { number, request, useQuery, type Notice, type Place } from "./api";

type LinkProps = {
  url: string;
  subject?: string;
  notify: Notice;
};

export function AtlasLink({ url, subject, notify }: LinkProps) {
  const label = subject
    ? t(
        `${subject} im Mineralienatlas öffnen`,
        `Open ${subject} in Mineralienatlas`,
      )
    : t("Mineralienatlas öffnen", "Open Mineralienatlas");
  return (
    <Link
      type="button"
      className="atlasLink"
      aria-label={label}
      title={`${label} (${t("Standardbrowser", "default browser")})\n${url}`}
      onClick={() =>
        request("openAtlas", { url }).catch((e) => notify(String(e), true))
      }
    >
      {subject ? "Mineralienatlas" : label}
      <Open16Regular />
    </Link>
  );
}

type PlaceProps = { place: Place; notify: Notice };

// Nur den gerade angezeigten Fundort lokal nachschlagen. Eine Änderung
// lässt den Kartenausschnitt und noch nicht gespeicherte Koordinaten intakt.
export function PlaceAtlas({ place, notify }: PlaceProps) {
  return <PlaceLink key={place.id} place={place} notify={notify} />;
}

function PlaceLink({ place, notify }: PlaceProps) {
  const { data, error } = useQuery<string | null>("atlasUrl", { id: place.id });
  const [saved, setSaved] = useState<string | null>();
  const [editing, setEditing] = useState(false);
  if (error) return <small role="alert">{error}</small>;
  if (data === undefined) return null;
  const url = saved === undefined ? data : saved;
  const label = url
    ? t("Atlas-Link bearbeiten", "Edit atlas link")
    : t("Atlas-Link hinzufügen", "Add atlas link");
  return (
    <div className="placeAtlas">
      {url && (
        <AtlasLink
          url={url}
          subject={t("Fundort", "locality")}
          notify={notify}
        />
      )}
      <Button
        size="small"
        appearance="subtle"
        title={label}
        aria-label={label}
        icon={url ? <LinkEdit16Regular /> : <LinkAdd16Regular />}
        onClick={(event) => {
          // WebKit fokussiert angeklickte Buttons nicht automatisch. Der
          // Dialog soll beim Schließen zu diesem Auslöser zurückkehren.
          event.currentTarget.focus({ preventScroll: true });
          setEditing(true);
        }}
      >
        {!url && label}
      </Button>
      {editing && (
        <AtlasDialog
          place={place}
          initial={url}
          cancel={() => setEditing(false)}
          saved={(next) => {
            setSaved(next);
            setEditing(false);
          }}
        />
      )}
    </div>
  );
}

function AtlasDialog({
  place,
  initial,
  cancel,
  saved,
}: {
  place: Place;
  initial: string | null;
  cancel: () => void;
  saved: (next: string | null) => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const cancelButton = useRef<HTMLButtonElement>(null);
  const [draft, setDraft] = useState(initial ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [removing, setRemoving] = useState(false);
  const disabled =
    busy || (!removing && (!draft.trim() || draft.trim() === initial));
  useLayoutEffect(() => {
    const el = dialog.current!;
    el.showModal();
    input.current?.select();
    return () => el.close();
  }, []);
  useLayoutEffect(() => {
    if (removing) cancelButton.current?.focus();
  }, [removing]);

  async function save() {
    if (disabled) return;
    setBusy(true);
    try {
      const url = await request<string | null>("setAtlasUrl", {
        id: place.id,
        url: removing ? null : draft.trim(),
      });
      saved(url);
    } catch (e) {
      setError(String(e));
      setBusy(false);
      input.current?.focus();
    }
  }
  return (
    <dialog
      className="confirm atlasDialog"
      ref={dialog}
      aria-labelledby="atlas-title"
      aria-describedby="atlas-place"
      onCancel={(event) => {
        event.preventDefault();
        if (!busy) cancel();
      }}
    >
      <form
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          void save();
        }}
      >
        <h2 id="atlas-title">
          {removing
            ? t("Atlas-Link entfernen?", "Remove atlas link?")
            : initial
              ? t("Atlas-Link bearbeiten", "Edit atlas link")
              : t(
                  "Fundort mit dem Mineralienatlas verknüpfen",
                  "Link locality to Mineralienatlas",
                )}
        </h2>
        <p id="atlas-place">
          <strong>{place.name}</strong>
          {place.count > 1 && (
            <span>
              {t(
                `Die Änderung gilt für alle ${number(place.count)} Stufen dieses Fundorts.`,
                `This change applies to all ${number(place.count)} specimens from this locality.`,
              )}
            </span>
          )}
        </p>
        {removing ? (
          <p>
            {t(
              "Der Fundort und seine Koordinaten bleiben erhalten.",
              "The locality and its coordinates will be kept.",
            )}
          </p>
        ) : (
          <Field
            label={t("Link zum Mineralienatlas", "Mineralienatlas link")}
            hint={
              error
                ? undefined
                : t(
                    "Füge die HTTPS-Adresse der Fundortseite oder ihren Kurzlink ein.",
                    "Paste the HTTPS address of the locality page or its short link.",
                  )
            }
            validationMessage={error || undefined}
          >
            <Input
              ref={input}
              type="url"
              value={draft}
              readOnly={busy}
              autoComplete="off"
              spellCheck={false}
              placeholder="https://www.mineralienatlas.de/…"
              onChange={(_, d) => {
                setError("");
                setDraft(d.value);
              }}
            />
          </Field>
        )}
        {removing && error && <p role="alert">{error}</p>}
        <div className="tools">
          {!initial && (
            <AtlasLink
              url="https://www.mineralienatlas.de/"
              notify={setError}
            />
          )}
          {initial && !removing && (
            <Button
              type="button"
              appearance="subtle"
              className="removeAtlas"
              icon={<LinkDismiss16Regular />}
              disabled={busy}
              onClick={() => {
                setError("");
                setRemoving(true);
              }}
            >
              {t("Link entfernen", "Remove link")}
            </Button>
          )}
          <Button
            ref={cancelButton}
            type="button"
            disabled={busy}
            onClick={cancel}
          >
            {t("Abbrechen", "Cancel")}
          </Button>
          <Button type="submit" appearance="primary" disabled={disabled}>
            {removing
              ? t("Link entfernen", "Remove link")
              : t("Speichern", "Save")}
          </Button>
        </div>
      </form>
    </dialog>
  );
}
