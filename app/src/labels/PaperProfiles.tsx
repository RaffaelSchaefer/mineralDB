import { useState } from "react";
import { Button, Select } from "@fluentui/react-components";
import { Delete20Regular, Save20Regular } from "@fluentui/react-icons";
import { t } from "../i18n";
import { Confirm } from "../shared";
import { Modal } from "./UI";
import {
  forNextSheet,
  validSettings,
  type Profile,
  type PrintSettings,
} from "./order";

export function PaperProfiles({
  settings,
  profiles,
  change,
  apply,
}: {
  settings: PrintSettings;
  profiles: Profile[];
  change: (profiles: Profile[]) => void;
  apply: (profile: Profile) => void;
}) {
  const [adding, add] = useState(false);
  const [name, rename] = useState("");
  const [removing, remove] = useState<Profile>();
  const current = JSON.stringify(forNextSheet(settings));
  const selected = profiles.find(
    (p) => JSON.stringify(forNextSheet(p)) === current,
  );
  const taken = profiles.some(
    (p) => p.name.toLowerCase() === name.trim().toLowerCase(),
  );
  const title = t("Blattprofil speichern", "Save paper profile");
  return (
    <div className="labelGroup">
      <div className="designChoice">
        <label className="labelSize">
          {t("Blattprofil", "Paper profile")}
          <Select
            disabled={!profiles.length}
            value={selected?.name ?? ""}
            onChange={(_, data) => {
              const profile = profiles.find((p) => p.name === data.value);
              if (profile) apply(profile);
            }}
          >
            <option value="" disabled>
              {t("Aktuelle Einstellungen", "Current settings")}
            </option>
            {profiles.map((profile) => (
              <option key={profile.name} value={profile.name}>
                {profile.name}
              </option>
            ))}
          </Select>
        </label>
        <Button
          appearance="subtle"
          disabled={!validSettings(settings) || !!selected}
          icon={<Save20Regular />}
          aria-label={title}
          title={title}
          onClick={() => {
            rename("");
            add(true);
          }}
        />
        {selected && (
          <Button
            appearance="subtle"
            icon={<Delete20Regular />}
            title={t("Blattprofil löschen", "Delete paper profile")}
            aria-label={t("Blattprofil löschen", "Delete paper profile")}
            onClick={() => remove(selected)}
          />
        )}
      </div>
      {adding && (
        <Modal label={title} close={() => add(false)}>
          <form
            onSubmit={(event) => {
              event.preventDefault();
              if (taken || !name.trim()) return;
              change([
                ...profiles,
                { ...forNextSheet(settings), name: name.trim() },
              ]);
              add(false);
            }}
          >
            <h2>{title}</h2>
            <label>
              {t("Profilname", "Profile name")}
              <input
                className="labelText"
                maxLength={70}
                value={name}
                onChange={(event) => rename(event.target.value)}
              />
            </label>
            {taken && (
              <small role="alert">
                {t(
                  "Dieser Name ist bereits vergeben.",
                  "This name is already in use.",
                )}
              </small>
            )}
            <div className="tools">
              <Button type="button" onClick={() => add(false)}>
                {t("Abbrechen", "Cancel")}
              </Button>
              <Button
                type="submit"
                appearance="primary"
                disabled={!name.trim() || taken}
              >
                {t("Speichern", "Save")}
              </Button>
            </div>
          </form>
        </Modal>
      )}
      {removing && (
        <Confirm
          title={t("Blattprofil löschen?", "Delete paper profile?")}
          text={
            t("Das Profil „", "The profile “") +
            removing.name +
            t(
              "“ wird von diesem Gerät entfernt.",
              "” will be removed from this device.",
            )
          }
          cancel={() => remove(undefined)}
          accept={() => {
            change(profiles.filter((p) => p !== removing));
            remove(undefined);
          }}
          action={t("Löschen", "Delete")}
        />
      )}
    </div>
  );
}
