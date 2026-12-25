import { Checkbox, Field, Input, Select } from "@fluentui/react-components";
import { useState } from "react";
import { t, locale } from "../i18n";
import type { SpecimenLabel } from "../api";
import {
  formats,
  parseMm,
  printPreferences,
  sameSize,
  type Size,
} from "./order";

function lengthText(value: number) {
  return value.toLocaleString(locale(), {
    useGrouping: false,
    maximumFractionDigits: 10,
  });
}

export function sizeText(size: Size) {
  return lengthText(size.width) + " × " + lengthText(size.height) + " mm";
}

export function labelInput(label?: SpecimenLabel | null) {
  return {
    width: label?.size ? lengthText(label.size.width) : "",
    height: label?.size ? lengthText(label.size.height) : "",
    provenance: label?.provenance ?? "",
    enqueue: false,
  };
}

type Entry = ReturnType<typeof labelInput>;

export function labelValue(input: Entry) {
  const { provenance, enqueue } = input;
  if (!input.width && !input.height) return { size: null, provenance, enqueue };
  const width = parseMm(input.width),
    height = parseMm(input.height);
  if (!width || !height) return;
  return { size: { width, height }, provenance, enqueue };
}

export function SpecimenLabelFields({
  value,
  change,
  isNew,
}: {
  value: Entry;
  change: (next: Entry) => void;
  isNew: boolean;
}) {
  const [choices] = useState(() => formats(printPreferences().sizes));
  const size = labelValue(value)?.size;
  const index = size ? choices.findIndex((item) => sameSize(item, size)) : -1;
  const [custom, setCustom] = useState(!!size && index < 0);
  return (
    <>
      <Field label={t("Dosengröße", "Box size")}>
        <Select
          value={custom ? "custom" : String(index)}
          onChange={(_, data) => {
            if (data.value === "custom") {
              setCustom(true);
              return;
            }
            setCustom(false);
            const choice = choices[Number(data.value)];
            change({
              ...value,
              width: choice ? lengthText(choice.width) : "",
              height: choice ? lengthText(choice.height) : "",
            });
          }}
        >
          <option value="-1">
            {t("Standard des Druckauftrags", "Print job default")}
          </option>
          {choices.map((choice, i) => (
            <option key={i} value={i}>
              {sizeText(choice)}
            </option>
          ))}
          <option value="custom">
            {t("Eigene Maße …", "Custom dimensions …")}
          </option>
        </Select>
      </Field>
      {custom && (
        <div className="specimenLabelSize">
          {(["width", "height"] as const).map((key) => (
            <Field
              key={key}
              label={
                key === "width"
                  ? t("Breite in mm", "Width in mm")
                  : t("Höhe in mm", "Height in mm")
              }
              validationMessage={
                labelValue(value) === undefined && !parseMm(value[key])
                  ? t("Über 0 bis 5.080 mm", "Above 0 up to 5,080 mm")
                  : undefined
              }
            >
              <Input
                inputMode="decimal"
                value={value[key]}
                onChange={(_, data) => change({ ...value, [key]: data.value })}
              />
            </Field>
          ))}
        </div>
      )}
      <Field
        label={t("Vorbesitz für Etiketten", "Previous owner for labels")}
        hint={t(
          "Nur eintragen, wenn der Name auf dem Etikett erscheinen darf.",
          "Only enter a name that may appear on the label.",
        )}
      >
        <Input
          value={value.provenance}
          maxLength={500}
          placeholder={t("z. B. ex. coll. …", "e.g. ex coll. …")}
          onChange={(_, data) => change({ ...value, provenance: data.value })}
        />
      </Field>
      {isNew && (
        <Checkbox
          checked={value.enqueue}
          label={t(
            "Beim Speichern zur Etikettenliste hinzufügen",
            "Add to the label list when saved",
          )}
          onChange={(_, data) => change({ ...value, enqueue: !!data.checked })}
        />
      )}
    </>
  );
}
