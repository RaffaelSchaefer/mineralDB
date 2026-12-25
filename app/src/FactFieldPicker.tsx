import { useEffect, useRef, useState } from "react";
import { Button, Checkbox } from "@fluentui/react-components";
import { Dismiss20Regular, Options20Regular } from "@fluentui/react-icons";
import {
  allFields,
  defaultFields,
  fieldGroups,
  fieldLabels,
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
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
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
        <h2 id="fact-title">Kenndaten auswählen</h2>
        <Button
          appearance="subtle"
          icon={<Dismiss20Regular />}
          aria-label="Schließen"
          onClick={close}
        />
      </div>
      <p id="fact-description">
        Diese Auswahl gilt für <strong>alle Stufen auf diesem Gerät</strong>.
        Pro Mineral erscheinen nur die verfügbaren Werte.
      </p>
      <div className="factPickerActions">
        <Button
          size="small"
          appearance="subtle"
          onClick={() => setValues(allFields)}
        >
          Alle auswählen
        </Button>
        <Button size="small" appearance="subtle" onClick={() => setValues([])}>
          Alle abwählen
        </Button>
        <Button
          size="small"
          appearance="subtle"
          onClick={() => setValues(defaultFields)}
        >
          Standard
        </Button>
      </div>
      <div className="factPickerGroups scroll">
        {fieldGroups.map(([name, group]) => (
          <fieldset key={name}>
            <legend>{name}</legend>
            {group.map((field) => (
              <Checkbox
                key={field}
                label={fieldLabels[field]}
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
          </fieldset>
        ))}
      </div>
      <div className="tools">
        <span aria-live="polite">
          {values.length} von {allFields.length} ausgewählt
        </span>
        <Button onClick={close}>Abbrechen</Button>
        <Button
          appearance="primary"
          onClick={() => {
            save(values);
            close();
          }}
        >
          Übernehmen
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
        aria-label="Kenndaten für alle Stufen auswählen"
        title="Sichtbare Felder für alle Stufen auswählen"
        onClick={() => setOpen(true)}
      >
        {props.compact ? "Felder" : "Felder wählen"}
      </Button>
      {open && <Picker {...props} close={() => setOpen(false)} />}
    </>
  );
}
