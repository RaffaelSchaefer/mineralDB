import { useLayoutEffect, useRef, useState } from "react";
import {
  Button,
  Checkbox,
  Field,
  Input,
  Select,
} from "@fluentui/react-components";
import {
  Add16Regular,
  Add20Regular,
  Checkmark16Regular,
  Delete20Regular,
  Edit20Regular,
} from "@fluentui/react-icons";
import { request, type CustomField, type Notice } from "./api";
import { customFieldTemplates, fieldKinds } from "./customFieldTemplates";
import { t } from "./i18n";
import { specimens } from "./PlaceResults";
import { Confirm } from "./shared";
import "./customFieldSettings.css";

function FieldDialog({
  field,
  fields,
  close,
  saved,
}: {
  field?: CustomField;
  fields: CustomField[];
  close: () => void;
  saved: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const [name, setName] = useState(field?.name ?? "");
  const [kind, setKind] = useState<CustomField["kind"]>(field?.kind ?? "text");
  const [unit, setUnit] = useState(field?.unit ?? "");
  const [confirmUnit, setConfirmUnit] = useState(false);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  useLayoutEffect(() => {
    const element = dialog.current!;
    element.showModal();
    input.current?.select();
    return () => element.close();
  }, []);

  const title = name.trim();
  const suffix = kind === "number" ? unit.trim() : "";
  const nameError = !title
    ? t("Gib einen Namen ein.", "Enter a name.")
    : Array.from(title).length > 100
      ? t("Höchstens 100 Zeichen.", "Use up to 100 characters.")
      : fields.some(
            (f) =>
              f.id !== field?.id &&
              f.name.toLowerCase() === title.toLowerCase(),
          )
        ? t(
            "Ein Feld mit diesem Namen gibt es schon.",
            "A field with this name already exists.",
          )
        : undefined;
  const unitError =
    Array.from(suffix).length > 30
      ? t("Höchstens 30 Zeichen.", "Use up to 30 characters.")
      : undefined;
  const changingUnit = field && field.count > 0 && suffix !== field.unit;
  const blocked =
    saving || !!nameError || !!unitError || (changingUnit && !confirmUnit);
  async function save() {
    if (blocked) return;
    setSaving(true);
    try {
      await request("saveCustomField", {
        id: field?.id,
        name: title,
        kind,
        unit: suffix,
        confirmUnit,
      });
      saved();
    } catch (e) {
      setError(String(e));
      setSaving(false);
    }
  }

  return (
    <dialog
      className="confirm customFieldDialog"
      ref={dialog}
      aria-labelledby="field-dialog-title"
      onCancel={(event) => {
        event.preventDefault();
        if (!saving) close();
      }}
    >
      <form
        className="form"
        onSubmit={(event) => {
          event.preventDefault();
          void save();
        }}
      >
        <h2 id="field-dialog-title">
          {field
            ? t("Feld bearbeiten", "Edit field")
            : t("Eigenes Feld anlegen", "Add custom field")}
        </h2>
        <Field
          label={t("Name", "Name")}
          required
          validationMessage={name || field ? nameError : undefined}
        >
          <Input
            ref={input}
            value={name}
            onChange={(_, d) => setName(d.value)}
          />
        </Field>
        <Field
          label={t("Feldtyp", "Field type")}
          hint={
            field?.count
              ? t(
                  "Der Typ bleibt fest, solange das Feld Werte enthält. Beim Umbenennen bleiben alle Werte erhalten.",
                  "The type is fixed while the field contains values. Renaming keeps all values.",
                )
              : field && field.kind !== kind
                ? t(
                    "Beim Typwechsel werden Filter für dieses Feld auch aus dem Verlauf entfernt.",
                    "Changing the type removes filters for this field, including from navigation history.",
                  )
                : undefined
          }
        >
          <Select
            value={kind}
            disabled={!!field?.count}
            onChange={(_, d) => setKind(d.value as CustomField["kind"])}
          >
            {Object.entries(fieldKinds).map(([key, labels]) => (
              <option key={key} value={key}>
                {t(labels[0], labels[1])}
              </option>
            ))}
          </Select>
        </Field>
        {kind === "number" && (
          <Field
            label={t("Einheit (optional)", "Unit (optional)")}
            validationMessage={unitError}
          >
            <Input
              value={unit}
              placeholder={t("z. B. mm oder g", "e.g. mm or g")}
              onChange={(_, d) => {
                setUnit(d.value);
                setConfirmUnit(false);
              }}
            />
          </Field>
        )}
        {changingUnit && (
          <Checkbox
            checked={confirmUnit}
            onChange={(_, d) => setConfirmUnit(!!d.checked)}
            label={t(
              `Einheit für ${specimens(field.count)} ändern. Die Zahlen werden nicht umgerechnet.`,
              `Change the unit for ${specimens(field.count)}. The numbers will not be converted.`,
            )}
          />
        )}
        {error && <div role="alert">{error}</div>}
        <div className="tools">
          <Button type="button" disabled={saving} onClick={close}>
            {t("Abbrechen", "Cancel")}
          </Button>
          <Button appearance="primary" type="submit" disabled={blocked}>
            {t("Speichern", "Save")}
          </Button>
        </div>
      </form>
    </dialog>
  );
}

export default function CustomFieldSettings({
  fields,
  title,
  hint,
  refresh,
  notify,
}: {
  fields: CustomField[];
  title: string;
  hint?: string;
  refresh: () => void;
  notify: Notice;
}) {
  const [editing, setEditing] = useState<CustomField | "new">();
  const [deleting, setDeleting] = useState<CustomField>();
  const [pending, setPending] = useState<string[]>([]);
  const busy = pending.length > 0;
  const names = new Set(fields.map((f) => f.name.toLowerCase()));

  async function change(
    action: "saveCustomField" | "deleteCustomField",
    params:
      | { name: string; kind: CustomField["kind"]; unit: string }
      | { id: number; count: number },
  ) {
    // Jede Vorlage separat sperren, damit auch schnelle Tastatureingaben ankommen.
    const key = "name" in params ? params.name : "";
    if (pending.includes(key)) return;
    setPending((prev) => [...prev, key]);
    setDeleting(undefined);
    try {
      await request(action, params);
    } catch (e) {
      notify(String(e), true);
    } finally {
      refresh();
      setPending((prev) => prev.filter((entry) => entry !== key));
    }
  }

  return (
    <>
      <div className="settingRow">
        <div className="settingInfo">
          <div>
            <strong>{title}</strong>
            <p>{hint}</p>
          </div>
        </div>
        <Button
          appearance="primary"
          disabled={busy}
          icon={<Add20Regular />}
          onClick={() => setEditing("new")}
        >
          {t("Feld anlegen", "Add field")}
        </Button>
      </div>
      <div className="settingRow customTemplates">
        <strong>{t("Vorlagen", "Templates")}</strong>
        <div className="tools">
          {customFieldTemplates.map(({ name: labels, kind, unit }) => {
            const name = t(labels[0], labels[1]);
            const added = labels.some((label) =>
              names.has(label.toLowerCase()),
            );
            const label = unit ? `${name} (${unit})` : name;
            const action = added
              ? t(`${label} bereits vorhanden`, `${label} already exists`)
              : t(`${label} hinzufügen`, `Add ${label}`);
            return (
              <Button
                key={name}
                size="small"
                title={action}
                aria-label={action}
                icon={added ? <Checkmark16Regular /> : <Add16Regular />}
                disabledFocusable={added || pending.includes(name)}
                onClick={() => change("saveCustomField", { name, kind, unit })}
              >
                {label}
              </Button>
            );
          })}
        </div>
      </div>
      {fields.map((field) => {
        const { id, name, kind, unit, count } = field;
        const remove = t(`„${name}“ löschen`, `Delete “${name}”`);
        const labels = fieldKinds[kind];
        return (
          <div className="settingRow customDefinition" key={id}>
            <div className="settingInfo">
              <div>
                <strong>{name}</strong>
                <p>
                  {[t(labels[0], labels[1]), unit, specimens(count)]
                    .filter(Boolean)
                    .join(" · ")}
                </p>
              </div>
            </div>
            <div className="tools">
              <Button
                appearance="subtle"
                icon={<Edit20Regular />}
                aria-label={t(`„${name}“ bearbeiten`, `Edit “${name}”`)}
                disabled={busy}
                onClick={() => setEditing(field)}
              >
                {t("Bearbeiten", "Edit")}
              </Button>
              <Button
                appearance="subtle"
                icon={<Delete20Regular />}
                aria-label={remove}
                title={remove}
                disabled={busy}
                onClick={() => setDeleting(field)}
              />
            </div>
          </div>
        );
      })}
      {editing && (
        <FieldDialog
          fields={fields}
          field={editing === "new" ? undefined : editing}
          close={() => setEditing(undefined)}
          saved={() => {
            setEditing(undefined);
            refresh();
          }}
        />
      )}
      {deleting && (
        <Confirm
          title={t("Feld endgültig löschen?", "Permanently delete field?")}
          text={
            deleting.count
              ? t(
                  `Du löschst „${deleting.name}“ und die gespeicherten Werte von ${specimens(deleting.count)}. Das gilt auch für Stufen im Papierkorb. Dies lässt sich nicht rückgängig machen.`,
                  `This will delete “${deleting.name}” and its values for ${specimens(deleting.count)}, including any in Trash. This cannot be undone.`,
                )
              : t(
                  `Das Feld „${deleting.name}“ ist leer.`,
                  `The field “${deleting.name}” is empty.`,
                )
          }
          action={
            deleting.count
              ? t("Feld und Werte löschen", "Delete field and values")
              : t("Feld löschen", "Delete field")
          }
          accept={() =>
            change("deleteCustomField", {
              id: deleting.id,
              count: deleting.count,
            })
          }
          cancel={() => setDeleting(undefined)}
        />
      )}
    </>
  );
}
