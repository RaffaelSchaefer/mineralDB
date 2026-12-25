import { useMemo, useState } from "react";
import { Combobox, Field, Link, Option } from "@fluentui/react-components";
import { number, useQuery, type Detail, type Fields } from "./api";
import { t } from "./i18n.ts";
import { correction } from "./spelling";
import {
  contextFor,
  currentEntry,
  rankSuggestions,
  type Suggestion,
  type SuggestionField,
} from "./suggestions";

type Props = {
  field: SuggestionField;
  label: string;
  fields: Fields;
  defaults?: Fields;
  original?: Detail;
  known?: Map<string, number>;
  change: (value: string) => void;
};

export function SuggestedInput({
  field,
  label,
  fields,
  defaults,
  original,
  known,
  change,
}: Props) {
  const [context, setContext] = useState<ReturnType<typeof contextFor>>();
  const [expanded, setExpanded] = useState(false);
  const value = fields[field];
  const entry = useMemo(() => currentEntry(field, value), [field, value]);
  const query = entry.text.toLowerCase();
  const lookup = context && (!known || Object.values(context).some(Boolean));
  const suggestions = useQuery<Suggestion[]>(
    "suggestions",
    lookup ? { field, id: original?.id, context } : null,
  );
  const ready =
    !!context && (!lookup || !!suggestions.data || !!suggestions.error);
  const ranked = useMemo(
    () => (ready ? rankSuggestions(suggestions.data ?? [], known) : []),
    [ready, suggestions.data, known],
  );
  const names = useMemo(() => ranked.map(([name]) => name), [ranked]);
  const count = known?.get(entry.text);
  const isNew = !count && value !== original?.fields[field];
  const alternative = useMemo(
    () => (isNew ? correction(query, names) : undefined),
    [isNew, query, names],
  );
  const replace = (name: string) => change(entry.replace(name));
  const options = [];
  for (const [name] of expanded ? ranked : []) {
    const key = name.toLowerCase();
    if (entry.entered.has(key) || !key.includes(query)) continue;
    options.push(
      <Option key={name} text={name} value={name} checkIcon={null}>
        {name}
      </Option>,
    );
    if (options.length === 25) break;
  }
  const offer = alternative && !entry.entered.has(alternative.toLowerCase());
  const open = expanded && (!!options.length || !!offer);
  return (
    <Field
      label={label}
      required={field === "mineral"}
      hint={
        offer && !open ? (
          <>
            {t("Meintest du", "Did you mean")}{" "}
            <Link
              as="button"
              type="button"
              onClick={() => replace(alternative)}
            >
              {t(`„${alternative}“`, `“${alternative}”`)}
            </Link>
            ?
          </>
        ) : count ? (
          number(count) +
          (count === 1 ? t(" Stufe", " specimen") : t(" Stufen", " specimens"))
        ) : suggestions.error ? (
          t(
            "Vorschläge sind gerade nicht verfügbar.",
            "Suggestions are currently unavailable.",
          )
        ) : undefined
      }
    >
      <Combobox
        freeform
        autoComplete="off"
        expandIcon={{
          "aria-label": open
            ? t(
                `Vorschläge für ${label} schließen`,
                `Close suggestions for ${label}`,
              )
            : t(
                `Vorschläge für ${label} anzeigen`,
                `Show suggestions for ${label}`,
              ),
        }}
        placeholder={
          field === "companions"
            ? t("z. B. Quarz, Calcit", "e.g. quartz, calcite")
            : undefined
        }
        positioning={{ autoSize: false, fallbackPositions: ["above"] }}
        value={value}
        selectedOptions={[]}
        open={open}
        disableAutoFocus
        listbox={{ className: "suggestions" }}
        onOpenChange={(_, d) => setExpanded(d.open)}
        onFocus={() => setContext(contextFor(field, fields, defaults))}
        onBlur={() => setExpanded(false)}
        onChange={(e) => {
          change(e.target.value);
          setExpanded(true);
        }}
        onOptionSelect={(e, d) => {
          // Fluent markiert beim Tippen den ersten Treffer. Tab lässt Freitext stehen.
          if ("key" in e && e.key === "Tab") return;
          if (d.optionValue) replace(d.optionValue);
        }}
      >
        {offer && (
          <Option value={alternative} text={alternative} checkIcon={null}>
            <span>
              {t("Meintest du", "Did you mean")}{" "}
              <strong>{t(`„${alternative}“`, `“${alternative}”`)}</strong>?
            </span>
          </Option>
        )}
        {options}
      </Combobox>
    </Field>
  );
}
