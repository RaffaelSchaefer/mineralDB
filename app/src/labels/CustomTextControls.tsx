import { Button, Checkbox, Select } from "@fluentui/react-components";
import { Dismiss16Regular } from "@fluentui/react-icons";
import { t } from "../i18n";
import { separators, type CustomText, type LabelFields } from "./customText";
import { maxDesignItems } from "./design";

export function CustomTextControls({
  fields,
  value,
  change,
}: {
  fields: LabelFields;
  value: CustomText;
  change: (custom: CustomText) => void;
}) {
  const { ids, separator, showName, showUnit } = value;
  const choices = [...fields.values()];
  const remaining = choices.filter((f) => !ids.includes(f.id));
  const options = (list: typeof choices) =>
    list.map(({ id, name, unit }) => (
      <option key={id} value={id}>
        {unit ? name + " (" + unit + ")" : name}
      </option>
    ));
  return (
    <>
      {ids.map((id, index) => {
        const field = id && fields.get(id);
        const remove = t(
          `Feld ${index + 1} entfernen`,
          `Remove field ${index + 1}`,
        );
        return (
          <div className="labelFieldChoice" key={index}>
            <Select
              aria-label={t(
                `Eigenes Feld ${index + 1}`,
                `Custom field ${index + 1}`,
              )}
              value={field ? field.id : ""}
              disabled={!fields.size}
              onChange={(e) => {
                const next = [...ids];
                const selected = Number(e.target.value);
                const previous = ids.indexOf(selected);
                if (previous >= 0) next[previous] = id;
                next[index] = selected;
                change({ ...value, ids: next });
              }}
            >
              {!field && (
                <option value="" disabled>
                  {t("Feld zuordnen …", "Link field …")}
                </option>
              )}
              {options(choices)}
            </Select>
            {ids.length > 1 && (
              <Button
                size="small"
                appearance="subtle"
                title={remove}
                aria-label={remove}
                icon={<Dismiss16Regular />}
                onClick={() =>
                  change({ ...value, ids: ids.filter((_, i) => i !== index) })
                }
              />
            )}
          </div>
        );
      })}
      {!fields.size && (
        <small>
          {t(
            "Lege zuerst unter Einstellungen → Eigene Felder ein Feld an.",
            "Add a field in Settings → Custom fields first.",
          )}
        </small>
      )}
      {remaining.length > 0 && ids.length < maxDesignItems && (
        <Select
          className="combineFields"
          aria-label={t("Mit Feld kombinieren", "Combine with field")}
          value=""
          onChange={(e) =>
            change({ ...value, ids: [...ids, Number(e.target.value)] })
          }
        >
          <option value="" disabled>
            {t("+ Mit Feld kombinieren …", "+ Combine with field …")}
          </option>
          {options(remaining)}
        </Select>
      )}
      {ids.length > 1 && (
        <label className="labelSize">
          {t("Trennzeichen", "Separator")}
          <Select
            value={separator}
            onChange={(e) => change({ ...value, separator: e.target.value })}
          >
            {separators.map((s) => (
              <option key={s} value={s}>
                {s.trim() || t("Leerzeichen", "Space")}
              </option>
            ))}
          </Select>
        </label>
      )}
      <Checkbox
        label={t("Feldname anzeigen", "Show field name")}
        checked={showName}
        onChange={() => change({ ...value, showName: !showName })}
      />
      {ids.some((id) => id && fields.get(id)?.unit) && (
        <Checkbox
          label={t("Einheit anzeigen", "Show unit")}
          checked={showUnit}
          onChange={() => change({ ...value, showUnit: !showUnit })}
        />
      )}
      {ids.length > 1 && (
        <small>
          {t(
            "Leere Angaben werden übersprungen. Ohne Feldnamen steht eine gemeinsame Einheit nur am Ende.",
            "Empty values are skipped. With field names off, a shared unit appears only at the end.",
          )}
        </small>
      )}
    </>
  );
}
