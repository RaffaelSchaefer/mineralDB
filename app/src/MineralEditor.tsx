import { useLayoutEffect, useMemo, useRef, useState } from "react";
import {
  Button,
  Checkbox,
  Field,
  Input,
  Select,
} from "@fluentui/react-components";
import {
  ArrowUndo16Regular,
  ChevronDown16Regular,
  ChevronRight16Regular,
  Dismiss20Regular,
  Edit16Regular,
} from "@fluentui/react-icons";
import { type Meta, type Notice, request } from "./api";
import { specimens } from "./PlaceResults";
import { Crystal, crystalSystems } from "./Crystal";
import {
  classificationFields,
  editableFields,
  fieldGroups,
  fieldLabel,
  type FactField,
} from "./factFields";
import { language, locale, t } from "./i18n";
import {
  affectedMinerals,
  catalogueName,
  type EditableFact,
  type MineralValues,
} from "./mineralEdits";
import { mineralDraft } from "./mineralDraft";
import { mineralReference, type MineralReference } from "./mineralInfo";
import { propertyText } from "./propertyText";
import { composition } from "./composition";
import "./mineralEditor.css";

type Props = {
  meta: Pick<Meta, "mineralEdits" | "minerals">;
  fields: FactField[];
  refresh: () => void;
  notify: Notice;
  close: () => void;
};

function scopeText(
  { count, names }: ReturnType<typeof affectedMinerals>,
  local: boolean,
) {
  if (!count)
    return t(
      "Zurzeit ist keine Stufe zugeordnet. Die Angaben bleiben in der Sammlung gespeichert.",
      "No specimens currently match. These properties stay in your collection.",
    );
  const list = new Intl.ListFormat(locale(), { type: "disjunction" }).format(
    names.slice(0, 3).map((n) => t("„" + n + "“", "“" + n + "”")),
  );
  return (
    <>
      {t("Gilt für ", "Applies to ")}
      <strong>{specimens(count)}</strong>{" "}
      {names.length > 3
        ? t(
            "in dieser Sammlung und deren Etiketten.",
            "in this collection and their labels.",
          )
        : t(
            "mit der Bezeichnung " + list + " und deren Etiketten.",
            "named " +
              list +
              (count === 1 ? " and its label." : " and their labels."),
          )}
      {local &&
        t(
          " Andere Mineralarten bleiben unverändert.",
          " Other species remain unchanged.",
        )}
    </>
  );
}

export function MineralEditor({
  mineral,
  initialField,
  meta,
  fields,
  refresh,
  notify,
  close,
}: Props & { mineral: MineralReference; initialField?: EditableFact }) {
  const { key, entry, name, base, edit, matches } = mineral;
  const dialog = useRef<HTMLDialogElement>(null);
  const [inputs, setInputs] = useState<MineralValues>({});
  const [note, setNote] = useState(edit?.note ?? "");
  const [assign, setAssign] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [expanded, expand] = useState(
    !!initialField && classificationFields.some((k) => k === initialField),
  );
  const title = entry ? catalogueName(entry, language() === "en") : name;
  const candidate = matches.length === 1 ? matches[0] : undefined;
  const { values, errors, hasValues, changed } = mineralDraft(
    base,
    edit?.values ?? {},
    inputs,
  );
  const target = assign && hasValues ? candidate : undefined;
  const scope = useMemo(
    () =>
      affectedMinerals(
        meta.minerals,
        meta.mineralEdits,
        target?.id ?? key,
        target ? key : undefined,
      ),
    [key, meta.minerals, meta.mineralEdits, target],
  );

  const hidden = editableFields.filter((k) => values[k] && !fields.includes(k));
  const removing = !!edit && !hasValues;
  const blocked =
    busy ||
    Object.keys(errors).length > 0 ||
    (!changed &&
      !(hasValues && (note.trim() !== (edit?.note ?? "") || target)));

  useLayoutEffect(() => {
    const el = dialog.current!;
    el.showModal();
    const focus = el.querySelector<HTMLInputElement | HTMLSelectElement>(
      "#mineral-" + (initialField ?? "formula"),
    );
    focus?.focus();
    if (focus instanceof HTMLInputElement) focus.select();
    return () => el.close();
  }, [initialField]);

  async function save() {
    if (blocked) return;
    setBusy(true);
    try {
      await request("saveMineralEdit", {
        key: target?.id ?? key,
        fromKey: target ? key : undefined,
        name: target?.name ?? name,
        values,
        note: hasValues ? note.trim() : "",
      });
      refresh();
      close();
      notify(
        removing
          ? t(
              "Eigene Kenndaten entfernt.",
              "Custom mineral properties removed.",
            )
          : t("Kenndaten gespeichert.", "Mineral properties saved."),
      );
    } catch (e) {
      setError(String(e));
      setBusy(false);
    }
  }

  function field(k: EditableFact) {
    const original = base[k] ?? "";
    const own = values[k] !== undefined;
    const raw = mineral.values[k] ?? "";
    const current = inputs[k] ?? (k === "system" ? raw : propertyText(k, raw));
    const label = fieldLabel(k);
    const id = "mineral-" + k;
    const reset = original
      ? t("Wiederherstellen", "Restore")
      : t("Angabe entfernen", "Remove value");
    function change(next: string) {
      setError("");
      setInputs((prev) => ({ ...prev, [k]: next }));
    }
    const group = k === "lapis" && mineral.code?.lapisGroup;
    const standard =
      propertyText(k, original) + (k === "density" ? " g/cm³" : "");
    return (
      <div key={k}>
        <Field
          label={
            <>
              {label}
              {own && (
                <span
                  className="ownFact"
                  title={t("Eigener Wert", "Custom value")}
                >
                  <Edit16Regular
                    aria-label={t("Eigener Wert", "Custom value")}
                  />
                </span>
              )}
            </>
          }
          validationMessage={errors[k]}
          hint={
            k === "formula" && own && !composition(values.formula)
              ? t(
                  "Aus dieser Formel lässt sich die Zusammensetzung nicht berechnen.",
                  "Composition cannot be calculated from this formula.",
                )
              : group && !own
                ? t(
                    "Im Katalog ist nur die Lapis-Gruppe hinterlegt.",
                    "Only the Lapis group is on file.",
                  )
                : undefined
          }
        >
          {k === "system" ? (
            <Select
              id={id}
              value={current}
              disabled={busy}
              onChange={(_, d) => change(d.value)}
              icon={{
                children: (
                  <>
                    <Crystal system={current} />
                    <ChevronDown16Regular />
                  </>
                ),
              }}
            >
              {!original && (
                <option value="">{t("Auswählen …", "Choose…")}</option>
              )}
              {original && !crystalSystems.includes(original) && (
                <option value={original}>{propertyText(k, original)}</option>
              )}
              {crystalSystems.map((s) => (
                <option key={s} value={s}>
                  {propertyText(k, s)}
                </option>
              ))}
            </Select>
          ) : (
            <Input
              id={id}
              value={current}
              disabled={busy}
              contentAfter={k === "density" ? "g/cm³" : undefined}
              spellCheck={false}
              autoComplete="off"
              placeholder={
                k === "mohs"
                  ? t("z. B. 5,5–6", "e.g. 5.5–6")
                  : t("Ergänzen …", "Add value…")
              }
              onChange={(_, d) => change(d.value)}
            />
          )}
        </Field>
        {own && (
          <div className="factReset">
            {original && (
              <span>
                {group
                  ? t("Lapis-Gruppe", "Lapis group")
                  : t("Katalog", "Catalogue")}{" "}
                · {standard}
              </span>
            )}
            <Button
              type="button"
              appearance="subtle"
              size="small"
              disabled={busy}
              aria-label={label + " · " + reset}
              icon={<ArrowUndo16Regular />}
              onClick={() => {
                change(k === "system" ? original : propertyText(k, original));
                dialog.current?.querySelector<HTMLElement>("#" + id)?.focus();
              }}
            >
              {reset}
            </Button>
          </div>
        )}
        {!own && original && inputs[k] !== undefined && !current.trim() && (
          <small>
            {t(
              "Nach dem Speichern gilt wieder der Katalogwert ",
              "Saving restores the catalogue value ",
            )}
            {standard}
          </small>
        )}
      </div>
    );
  }

  return (
    <dialog
      className="confirm mineralEditor"
      ref={dialog}
      aria-labelledby="editFactTitle"
      aria-describedby="editFactScope"
      onCancel={(e) => {
        e.preventDefault();
        if (!busy) close();
      }}
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void save();
        }}
      >
        <div className="factPickerHeading">
          <h2 id="editFactTitle">
            {entry || edit
              ? t(
                  "Kenndaten für " + title + " bearbeiten",
                  "Edit properties for " + title,
                )
              : t(
                  "Kenndaten für " + title + " ergänzen",
                  "Add properties for " + title,
                )}
          </h2>
          <Button
            type="button"
            appearance="subtle"
            disabled={busy}
            icon={<Dismiss20Regular />}
            aria-label={t("Schließen", "Close")}
            onClick={close}
          />
        </div>
        <p id="editFactScope">{scopeText(scope, !entry && !target)}</p>
        <div className="editorContents scroll">
          {candidate && (
            <div className="assignment">
              <strong>
                {t("Neuer Katalogtreffer", "New catalogue match")} ·{" "}
                {catalogueName(candidate, language() === "en")} ({candidate.id})
              </strong>
              {meta.mineralEdits[candidate.id] ? (
                <p>
                  {t(
                    "Für diese Art gibt es bereits eigene Werte. Beide Einträge bleiben getrennt.",
                    "This species already has custom values. The two entries remain separate.",
                  )}
                </p>
              ) : (
                <Checkbox
                  disabled={busy || !hasValues}
                  checked={assign && hasValues}
                  onChange={(_, d) => setAssign(!!d.checked)}
                  label={t(
                    "Eigene Werte auf diese Art und ihre Synonyme übertragen",
                    "Apply my values to this species and its synonyms",
                  )}
                />
              )}
            </div>
          )}
          <h3>{t(...fieldGroups[0][0])}</h3>
          <div className="editFacts">{fieldGroups[0][1].map(field)}</div>
          <details
            open={expanded}
            onToggle={(e) => expand(e.currentTarget.open)}
          >
            <summary>
              {t(...fieldGroups[1][0])}
              <ChevronRight16Regular />
            </summary>
            <div className="editFacts codes">
              {classificationFields.map(field)}
            </div>
          </details>
          <Field
            label={t(
              "Quelle oder Anmerkung (optional)",
              "Source or note (optional)",
            )}
          >
            <Input
              value={note}
              maxLength={1000}
              disabled={busy || removing}
              onChange={(_, d) => setNote(d.value)}
              placeholder={t("z. B. Literaturangabe", "e.g. a reference")}
            />
          </Field>
          {hidden.length > 0 && (
            <p className="editHint">
              {t("Über „Felder“ einblenden", "Show via “Fields”")} ·{" "}
              {hidden.map(fieldLabel).join(", ")}
            </p>
          )}
          {removing && (
            <output>
              {t(
                "Beim Speichern werden die eigenen Angaben samt Anmerkung entfernt.",
                "Saving removes your custom values and note.",
              )}
            </output>
          )}
        </div>
        {error && <div role="alert">{error}</div>}
        <div className="tools">
          <Button type="button" disabled={busy} onClick={close}>
            {t("Abbrechen", "Cancel")}
          </Button>
          <Button type="submit" appearance="primary" disabled={blocked}>
            {removing
              ? t("Eigene Angaben entfernen", "Remove custom values")
              : t("Änderungen speichern", "Save changes")}
          </Button>
        </div>
      </form>
    </dialog>
  );
}

export default function MineralChanges(props: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [selected, select] = useState<string>();
  const edits = props.meta.mineralEdits;
  useLayoutEffect(() => {
    const el = dialog.current!;
    el.showModal();
    return () => el.close();
  }, []);
  const list = Object.entries(edits).sort((a, b) =>
    a[1].name.localeCompare(b[1].name, locale()),
  );
  return (
    <>
      <dialog
        className="confirm mineralChanges"
        aria-labelledby="changesTitle"
        ref={dialog}
        onCancel={props.close}
      >
        <div className="factPickerHeading">
          <h2 id="changesTitle">
            {t("Eigene Kenndaten", "Custom mineral properties")}
          </h2>
          <Button
            appearance="subtle"
            icon={<Dismiss20Regular />}
            aria-label={t("Schließen", "Close")}
            onClick={props.close}
          />
        </div>
        <div className="scroll">
          {list.map(([key, edit]) => (
            <button
              type="button"
              key={key}
              className="plain"
              onClick={() => select(key)}
            >
              <span>
                <strong>{edit.name}</strong> ·{" "}
                {key.startsWith("name:")
                  ? t("Nur dieser Name", "Exact name only")
                  : key}
                <small>
                  {editableFields
                    .filter((k) => edit.values[k])
                    .map(fieldLabel)
                    .join(", ")}
                </small>
              </span>
              <ChevronRight16Regular />
            </button>
          ))}
        </div>
      </dialog>
      {selected && edits[selected] && (
        <MineralEditor
          {...props}
          mineral={mineralReference(edits[selected].name, edits, selected)}
          close={() => select(undefined)}
        />
      )}
    </>
  );
}
