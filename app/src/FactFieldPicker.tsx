import { t } from "./i18n";
import { useLayoutEffect, useRef, useState } from "react";
import { Button, Checkbox } from "@fluentui/react-components";
import { Dismiss20Regular, Options20Regular } from "@fluentui/react-icons";
import {
  allFields,
  classificationHint,
  defaultFields,
  fieldGroups,
  fieldLabel,
  type FactField,
} from "./factFields";
import "./factFields.css";

type Props = {
  fields: FactField[];
  save: (fields: FactField[]) => void;
  compact?: boolean;
};

function Picker({ fields, save, close }: Props & { close: () => void }) {
  const [values, setValues] = useState(fields);
  const hint = classificationHint(values);
  const dialog = useRef<HTMLDialogElement>(null);
  useLayoutEffect(() => {
    const el = dialog.current!;
    el.showModal();
    return () => el.close();
  }, []);
  return (
    <dialog
      ref={dialog}
      className="confirm factPicker"
      aria-labelledby="fact-title"
      aria-describedby="fact-description"
      onCancel={close}
    >
      <div className="factPickerHeading">
        <h2 id="fact-title">
          {t("Kenndaten auswählen", "Choose mineral properties")}
        </h2>
        <Button
          appearance="subtle"
          icon={<Dismiss20Regular />}
          aria-label={t("Schließen", "Close")}
          onClick={close}
        />
      </div>
      <p id="fact-description">
        {t("Diese Auswahl gilt für", "This selection applies to")}{" "}
        <strong>
          {t("alle Stufen auf diesem Gerät", "all specimens on this device")}
        </strong>
        .{" "}
        {t(
          "Pro Mineral erscheinen nur die verfügbaren Werte.",
          "Only available properties appear for each mineral.",
        )}
      </p>
      <div className="factPickerActions">
        <Button
          size="small"
          appearance="subtle"
          onClick={() => setValues(allFields)}
        >
          {t("Alle auswählen", "Select all")}
        </Button>
        <Button size="small" appearance="subtle" onClick={() => setValues([])}>
          {t("Alle abwählen", "Clear all")}
        </Button>
        <Button
          size="small"
          appearance="subtle"
          onClick={() => setValues(defaultFields)}
        >
          {t("Standard", "Defaults")}
        </Button>
      </div>
      <div className="factPickerGroups scroll">
        {fieldGroups.map(([name, group]) => (
          <fieldset key={name[0]}>
            <legend>{t(name[0], name[1])}</legend>
            {group.map((field) => (
              <Checkbox
                key={field}
                label={fieldLabel(field)}
                checked={values.includes(field)}
                onChange={(_, data) =>
                  setValues((prev) =>
                    data.checked
                      ? [...prev, field]
                      : prev.filter((k) => k !== field),
                  )
                }
              />
            ))}
            {hint && group.some((field) => field === "mineralClass") && (
              <output>{hint}</output>
            )}
          </fieldset>
        ))}
      </div>
      <div className="tools">
        <span aria-live="polite">
          {values.length} {t("von", "of")} {allFields.length}{" "}
          {t("ausgewählt", "selected")}
        </span>
        <Button onClick={close}>{t("Abbrechen", "Cancel")}</Button>
        <Button
          appearance="primary"
          onClick={() => {
            save(values);
            close();
          }}
        >
          {t("Übernehmen", "Apply")}
        </Button>
      </div>
    </dialog>
  );
}

export default function FactFieldPicker(props: Props) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button
        size={props.compact ? "small" : "medium"}
        appearance={props.compact ? "subtle" : "secondary"}
        icon={<Options20Regular />}
        aria-label={t(
          "Kenndaten für alle Stufen auswählen",
          "Choose mineral properties for all specimens",
        )}
        title={t(
          "Sichtbare Felder für alle Stufen auswählen",
          "Choose visible fields for all specimens",
        )}
        onClick={() => setOpen(true)}
      >
        {props.compact
          ? t("Felder", "Fields")
          : t("Felder wählen", "Choose fields")}
      </Button>
      {open && <Picker {...props} close={() => setOpen(false)} />}
    </>
  );
}
