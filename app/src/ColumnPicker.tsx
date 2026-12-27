import { useLayoutEffect, useRef, useState } from "react";
import { Button, Checkbox, SearchBox } from "@fluentui/react-components";
import { ColumnTriple20Regular } from "@fluentui/react-icons";
import { request, type CustomField } from "./api";
import { t } from "./i18n";
import "./factFields.css";
import "./collectionColumns.css";

type Props = {
  fields: CustomField[];
  applied: (ids: number[]) => void;
};

function Picker({ fields, applied, close }: Props & { close: () => void }) {
  const [selected, setSelected] = useState(
    () => new Set(fields.filter((f) => f.visible).map((f) => f.id)),
  );
  const [search, setSearch] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const dialog = useRef<HTMLDialogElement>(null);
  useLayoutEffect(() => {
    const el = dialog.current!;
    el.showModal();
    return () => el.close();
  }, []);
  const term = search.trim().toLowerCase();
  const matches = fields.filter(({ name }) =>
    name.toLowerCase().includes(term),
  );
  const all = matches.length > 0 && matches.every(({ id }) => selected.has(id));
  function toggle(items: CustomField[], checked: boolean) {
    const next = new Set(selected);
    for (const { id } of items) {
      if (checked) next.add(id);
      else next.delete(id);
    }
    setSelected(next);
  }
  async function save() {
    setSaving(true);
    try {
      const ids = [...selected];
      await request("setCustomColumns", { ids });
      applied(ids);
      close();
    } catch (reason) {
      setError(String(reason));
      setSaving(false);
    }
  }
  return (
    <dialog
      className="confirm factPicker columnPicker"
      ref={dialog}
      aria-labelledby="columns-title"
      aria-describedby="columns-description"
      onCancel={(event) => (saving ? event.preventDefault() : close())}
    >
      <h2 id="columns-title">
        {t("Eigene Felder als Spalten", "Custom fields as columns")}
      </h2>
      <p id="columns-description">
        {t(
          "Wähle die Felder, die neben dem Mineral stehen sollen. Excel enthält immer alle eigenen Felder.",
          "Choose which fields to show next to the mineral. Excel always includes all custom fields.",
        )}
      </p>
      <div className="factPickerActions">
        {fields.length > 10 && (
          <SearchBox
            placeholder={t("Feld suchen", "Find a field")}
            aria-label={t("Feld suchen", "Find a field")}
            dismiss={
              search
                ? { "aria-label": t("Suche löschen", "Clear search") }
                : null
            }
            value={search}
            onChange={(_, data) => setSearch(data.value)}
          />
        )}
        <Button
          size="small"
          appearance="subtle"
          disabled={!matches.length || saving}
          onClick={() => toggle(matches, !all)}
        >
          {term
            ? all
              ? t("Treffer abwählen", "Clear matches")
              : t("Treffer auswählen", "Select matches")
            : all
              ? t("Alle abwählen", "Clear all")
              : t("Alle auswählen", "Select all")}
        </Button>
      </div>
      <div className="factPickerGroups scroll">
        {matches.map((field) => (
          <Checkbox
            key={field.id}
            label={field.unit ? `${field.name} (${field.unit})` : field.name}
            disabled={saving}
            checked={selected.has(field.id)}
            onChange={(_, data) => toggle([field], !!data.checked)}
          />
        ))}
        {!matches.length && <span>{t("Keine Treffer", "No matches")}</span>}
      </div>
      {error && <p role="alert">{error}</p>}
      <div className="tools">
        <span aria-live="polite">
          {selected.size} {t("von", "of")} {fields.length}{" "}
          {t("ausgewählt", "selected")}
        </span>
        <Button disabled={saving} onClick={close}>
          {t("Abbrechen", "Cancel")}
        </Button>
        <Button disabled={saving} appearance="primary" onClick={save}>
          {t("Übernehmen", "Apply")}
        </Button>
      </div>
    </dialog>
  );
}

export function ColumnPicker(props: Props) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button
        className="columnPickerButton"
        appearance="subtle"
        icon={<ColumnTriple20Regular />}
        title={t(
          "Eigene Felder als Spalten auswählen",
          "Choose custom fields as columns",
        )}
        onClick={() => setOpen(true)}
      >
        {t("Spalten", "Columns")}
      </Button>
      {open && <Picker {...props} close={() => setOpen(false)} />}
    </>
  );
}
