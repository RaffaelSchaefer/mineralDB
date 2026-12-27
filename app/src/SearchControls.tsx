import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
} from "react";
import { Button, Input, SearchBox, Select } from "@fluentui/react-components";
import {
  Add16Regular,
  Dismiss16Regular,
  Filter20Regular,
  Subtract16Regular,
} from "@fluentui/react-icons";
import { useQuery, type Meta } from "./api";
import {
  customFilterInput,
  customInputValue,
  formatCustomValue,
} from "./customFields";
import { highlight } from "./Highlight";
import { locale, t } from "./i18n.ts";
import { matchTerms } from "./matches";
import {
  acceptSearch,
  acquisitionKind,
  acquisitionKinds,
  customKey,
  editRule,
  isCustom,
  isTextField,
  parseSearch,
  searchFieldLabel,
  searchFields,
  type Rule,
  type Search,
  type SearchField,
} from "./search";
import "./search.css";

function missing() {
  return t("Ohne Angabe", "Not specified");
}

function filterAction(exclude: boolean, text?: string) {
  if (!text)
    return exclude
      ? t("Ausschließen", "Exclude")
      : t("Einschließen", "Include");
  return exclude
    ? t(`${text} ausschließen`, `Exclude ${text}`)
    : t(`${text} einschließen`, `Include ${text}`);
}

type Choice = { field: SearchField; value: string; name: string };
type Editor = { field: SearchField; term: string; original?: Rule };
type Props = {
  search: Search;
  meta: Meta;
  change: (next: Search) => void;
  reset: () => void;
};

function options(meta: Meta, region: string) {
  const countries = [
    ...new Set(meta.places.map((p) => p.country).filter(Boolean)),
  ].sort((a, b) => a.localeCompare(b, region));
  const places = new Map(meta.places.map((p) => [String(p.id), p.name]));
  const values: Record<SearchField, Choice[]> = {
    text: [],
    mineral: [],
    companions: [],
    form: [],
    country: [],
    kind: [],
    place: [],
  };
  for (const field of searchFields) {
    if (field !== "text")
      values[field].push({ field, value: "", name: missing() });
  }
  for (const [name] of meta.minerals)
    values.mineral.push({ field: "mineral", value: name, name });
  for (const name of countries)
    values.country.push({ field: "country", value: name, name });
  for (const value of acquisitionKinds)
    values.kind.push({ field: "kind", value, name: acquisitionKind(value) });
  for (const [id, name] of places)
    values.place.push({ field: "place", value: id, name });
  return { values, places };
}

// Exakte Namen vor Wortanfängen und sonstigen Teiltreffern anzeigen.
function matches(values: Choice[], term: string, limit: number) {
  const key = term.toLowerCase();
  const exact: Choice[] = [],
    prefix: Choice[] = [],
    rest: Choice[] = [];
  for (const item of values) {
    const name = item.name.toLowerCase();
    if (name === key) exact.push(item);
    else if (name.startsWith(key) && prefix.length < limit) prefix.push(item);
    else if (rest.length < limit && name.includes(key)) rest.push(item);
  }
  return [...exact, ...prefix, ...rest].slice(0, limit);
}

export function SearchControls({ search, meta, change, reset }: Props) {
  const root = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const editInput = useRef<HTMLInputElement>(null);
  const [suggest, setSuggest] = useState(false);
  const [editor, setEditor] = useState<Editor>();
  const open = !!editor || suggest;
  const { q, rules } = search;
  const { customFields } = meta;
  const allFields = useMemo(
    () => [...searchFields, ...customFields.map(customKey)],
    [customFields],
  );
  const definition = customFields.find((f) => customKey(f) === editor?.field);
  const typed = definition?.kind === "date" || definition?.kind === "number";
  const parsed = useMemo(() => parseSearch(q), [q]);
  const region = locale();
  const { values, places } = useMemo(
    () => options(meta, region),
    [meta, region],
  );
  const term = editor ? editor.term.trim() : parsed.value;
  const { candidate, error: termError } = customFilterInput(definition, term);
  const matchTerm = useMemo(() => matchTerms([term]), [term]);
  const { data: suggestions } = useQuery<string[]>(
    "filterValues",
    editor &&
      !termError &&
      (editor.field === "companions" || editor.field === "form" || definition)
      ? { field: editor.field, term }
      : null,
    0,
    term ? 125 : 0,
  );
  const choices = useMemo(() => {
    if (!open || termError) return [];
    const results: Choice[] = [];
    if (editor && definition) {
      const { field } = editor;
      if (!term) results.push({ field, value: "", name: missing() });
      else if (candidate)
        results.push({
          field,
          value: candidate,
          name: formatCustomValue(definition, candidate),
        });
      for (const value of suggestions ?? []) {
        if (value.toLowerCase() !== candidate?.toLowerCase())
          results.push({
            field,
            value,
            name: formatCustomValue(definition, value),
          });
      }
      return results;
    }
    for (const field of editor ? [editor.field] : searchFields) {
      if (isCustom(field)) continue;
      if (isTextField(field)) {
        if (term) results.push({ field, value: term, name: term });
        if (editor && field !== "text") {
          if (!term) results.push(...values[field]);
          for (const name of suggestions ?? []) {
            if (name.toLowerCase() !== term.toLowerCase())
              results.push({ field, value: name, name });
          }
        }
      } else {
        results.push(
          ...matches(
            values[field],
            term,
            editor ? 40 : field === "mineral" ? 3 : 2,
          ),
        );
      }
    }
    return results;
  }, [
    open,
    editor,
    term,
    values,
    suggestions,
    definition,
    termError,
    candidate,
  ]);
  const minus = editor
    ? !!editor.original?.exclude
    : parsed.start >= 0 && q[parsed.start] !== "+";

  function close() {
    setEditor(undefined);
    setSuggest(false);
  }
  function focusSearch() {
    close();
    input.current?.focus();
  }
  useEffect(() => {
    function shortcut(e: globalThis.KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "f") {
        e.preventDefault();
        close();
        input.current?.select();
      }
    }
    function outside(e: Event) {
      if (!root.current?.contains(e.target as Node)) close();
    }
    window.addEventListener("keydown", shortcut);
    document.addEventListener("pointerdown", outside);
    document.addEventListener("focusin", outside);
    return () => {
      window.removeEventListener("keydown", shortcut);
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("focusin", outside);
    };
  }, []);
  const editing = !!editor;
  useEffect(() => {
    if (editing) editInput.current?.select();
  }, [editing]);

  function nameOf(rule: Rule) {
    if (!rule.value) return missing();
    const custom = customFields.find((f) => customKey(f) === rule.field);
    if (custom) return formatCustomValue(custom, rule.value);
    if (rule.field === "kind") return acquisitionKind(rule.value);
    return rule.field === "place"
      ? (places.get(rule.value) ?? t("Fundort #", "Locality #") + rule.value)
      : rule.value;
  }
  function showEditor(original?: Rule) {
    setSuggest(false);
    const custom = customFields.find((f) => customKey(f) === original?.field);
    setEditor({
      original,
      field: original?.field ?? "mineral",
      term: original?.value
        ? custom
          ? customInputValue(custom, original.value)
          : nameOf(original)
        : "",
    });
  }
  function replace(original?: Rule, next?: Rule) {
    change(editRule(search, original, next));
    focusSearch();
  }
  function choose({ field, value }: Choice, exclude: boolean) {
    const rule: Rule = { field, value, exclude };
    if (definition) rule.customKind = definition.kind;
    if (editor) replace(editor.original, rule);
    else {
      change(acceptSearch(search, rule));
      focusSearch();
    }
  }

  function keys(e: KeyboardEvent<HTMLDivElement>) {
    if (e.nativeEvent.isComposing) return;
    const target = e.target as HTMLElement;
    if (e.key === "Escape" && open) {
      e.preventDefault();
      e.stopPropagation();
      focusSearch();
      return;
    }
    if (target === input.current || target === editInput.current) {
      if (e.key === "Enter") {
        e.preventDefault();
        if (editor) {
          if (candidate && choices[0]) choose(choices[0], minus);
        } else if (parsed.pending) setSuggest(true);
        else {
          if (parsed.start >= 0) change(acceptSearch(search));
          close();
        }
      } else if (
        e.key === "ArrowDown" &&
        (target as HTMLInputElement).type !== "date"
      ) {
        e.preventDefault();
        if (!open) setSuggest(true);
        else
          root.current
            ?.querySelector<HTMLButtonElement>(".searchChoice .preferred")
            ?.focus();
      }
      return;
    }
    const row = target.closest(".searchChoice");
    if (!row) return;
    const adjacent =
      e.key === "ArrowUp" ? row.previousElementSibling : row.nextElementSibling;
    if (e.key === "ArrowUp" || e.key === "ArrowDown") {
      e.preventDefault();
      if (adjacent)
        adjacent
          .querySelector<HTMLButtonElement>(
            target.closest(".negative") ? ".negative" : ".positive",
          )
          ?.focus();
      else if (e.key === "ArrowUp")
        (editor ? editInput : input).current?.focus();
    }
    if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
      e.preventDefault();
      row
        .querySelector<HTMLButtonElement>(
          e.key === "ArrowLeft" ? ".positive" : ".negative",
        )
        ?.focus();
    }
  }
  return (
    <div ref={root} className="searchControls" onKeyDownCapture={keys}>
      <div className="searchLine" data-tutorial="search">
        <SearchBox
          id="search"
          input={{ ref: input }}
          aria-label={t("Sammlung durchsuchen", "Search collection")}
          dismiss={
            q ? { "aria-label": t("Suche löschen", "Clear search") } : null
          }
          placeholder={
            rules.length
              ? t("Weitere Begriffe …", "More search terms …")
              : t(
                  "Nummer, Mineral, Fundort … oder + Silber − Quarz",
                  "Number, mineral, locality … or + Silver − Quartz",
                )
          }
          aria-controls={suggest ? "searchChoices" : undefined}
          value={q}
          onFocus={() => setEditor(undefined)}
          onClick={() => {
            if (q.trim()) setSuggest(true);
          }}
          onChange={(_, d) => {
            setEditor(undefined);
            setSuggest(!!d.value.trim());
            change({ q: d.value, rules });
          }}
        />
        <Button
          icon={<Filter20Regular />}
          aria-expanded={editing}
          onClick={() => (editor ? focusSearch() : showEditor())}
        >
          {t("Filter hinzufügen", "Add filter")}
        </Button>
        {(rules.length > 0 || q.trim()) && (
          <Button
            appearance="subtle"
            onClick={() => {
              reset();
              focusSearch();
            }}
          >
            {t("Alles zurücksetzen", "Reset all")}
          </Button>
        )}
        {open && (
          <fieldset
            className={"searchPicker" + (editor ? " editing" : "")}
            aria-label={
              editor
                ? t("Filter bearbeiten", "Edit filter")
                : t("Suchvorschläge", "Search suggestions")
            }
          >
            <div className="pickerTop">
              {editor ? (
                <>
                  <Select
                    aria-label={t("Filterfeld", "Filter field")}
                    title={definition?.name}
                    value={editor.field}
                    onChange={(e) => {
                      setEditor({
                        ...editor,
                        field: e.target.value as SearchField,
                        term: "",
                      });
                      editInput.current?.focus();
                    }}
                  >
                    {searchFields.map((field) => (
                      <option key={field} value={field}>
                        {searchFieldLabel(field)}
                      </option>
                    ))}
                    {!!customFields.length && (
                      <optgroup label={t("Eigene Felder", "Custom fields")}>
                        {customFields.map((field) => (
                          <option key={field.id} value={customKey(field)}>
                            {field.name}
                            {field.unit ? ` (${field.unit})` : ""}
                          </option>
                        ))}
                      </optgroup>
                    )}
                  </Select>
                  <Input
                    ref={editInput}
                    aria-label={t("Filterwert", "Filter value")}
                    type={definition?.kind === "date" ? "date" : "text"}
                    inputMode={
                      definition?.kind === "number" ? "decimal" : undefined
                    }
                    contentAfter={
                      definition?.unit ? (
                        <span title={definition.unit}>{definition.unit}</span>
                      ) : undefined
                    }
                    placeholder={
                      definition?.kind === "number"
                        ? t("Zahl eingeben", "Enter a number")
                        : isTextField(editor.field) || definition
                          ? t(
                              "Enthaltenen Text eingeben",
                              "Enter text to match",
                            )
                          : t("Wert suchen …", "Find a value …")
                    }
                    value={editor.term}
                    onChange={(_, data) =>
                      setEditor({ ...editor, term: data.value })
                    }
                  />
                </>
              ) : (
                <span>
                  {parsed.pending
                    ? minus
                      ? t("Wert ausschließen", "Exclude a value")
                      : t("Wert einschließen", "Include a value")
                    : parsed.start >= 0
                      ? t(
                          "Enter übernimmt die Filter",
                          "Press Enter to apply filters",
                        )
                      : t("Als Filter übernehmen", "Apply as a filter")}
                </span>
              )}
              <Button
                size="small"
                appearance="subtle"
                icon={<Dismiss16Regular />}
                aria-label={t("Auswahl schließen", "Close suggestions")}
                onClick={focusSearch}
              />
            </div>
            <div
              id="searchChoices"
              className="searchChoices"
              key={editor?.field}
            >
              {choices.map((c) => {
                const name = searchFieldLabel(c.field, customFields);
                const operator = !c.value
                  ? " · "
                  : isTextField(c.field) || (isCustom(c.field) && !typed)
                    ? t(
                        " enthält ",
                        c.field === "companions" ? " contain " : " contains ",
                      )
                    : t(" ist ", " is ");
                const title = name + operator + c.name;
                // Auch bei langen Beschreibungen die Fundstelle im Vorschlag zeigen.
                const at = isCustom(c.field)
                  ? c.name.toLowerCase().indexOf(term.toLowerCase())
                  : -1;
                const preview =
                  at > 32
                    ? "… " +
                      c.name
                        .slice(at - 20)
                        .replace(/^\S{0,19}\s+|^[\uDC00-\uDFFF]/u, "")
                    : c.name;
                return (
                  <div className="searchChoice" key={c.field + ":" + c.value}>
                    <span title={title}>
                      <span className="choiceLabel">
                        <span className="choiceField">{name}</span>
                        {operator}
                      </span>
                      {highlight(preview, matchTerm(preview))}
                    </span>
                    <Button
                      size="small"
                      appearance="subtle"
                      icon={<Add16Regular />}
                      className={"positive" + (!minus ? " preferred" : "")}
                      aria-label={filterAction(false, title)}
                      onClick={() => choose(c, false)}
                    >
                      {filterAction(false)}
                    </Button>
                    <Button
                      size="small"
                      appearance="subtle"
                      icon={<Subtract16Regular />}
                      className={"negative" + (minus ? " preferred" : "")}
                      aria-label={filterAction(true, title)}
                      onClick={() => choose(c, true)}
                    >
                      {filterAction(true)}
                    </Button>
                  </div>
                );
              })}
              {!choices.length && (
                <output className="noChoice">
                  {termError ||
                    (candidate === undefined
                      ? t("Zahl vervollständigen", "Finish entering the number")
                      : term
                        ? t(
                            "Kein passender Wert in der Sammlung.",
                            "No matching value in your collection.",
                          )
                        : t("Schlagwort eingeben", "Enter a keyword"))}
                </output>
              )}
            </div>
          </fieldset>
        )}
      </div>
      {!!rules.length && (
        <div className="activeRules">
          {[false, true].map((exclude) => {
            const group = allFields.flatMap((field) =>
              rules.filter((r) => r.field === field && r.exclude === exclude),
            );
            if (!group.length) return null;
            return (
              <div
                className={"ruleRow" + (exclude ? " negative" : "")}
                key={String(exclude)}
              >
                <span className="ruleLabel">{filterAction(exclude)}</span>
                {group.map((rule, i) => {
                  const name =
                    rule.field === "text"
                      ? ""
                      : searchFieldLabel(rule.field, customFields);
                  const value = nameOf(rule);
                  const text = name ? name + " · " + value : value;
                  return (
                    <span
                      className="ruleItem"
                      key={rule.field + ":" + rule.value}
                    >
                      {i > 0 && !exclude && (
                        <span className="joiner">
                          {rule.field === group[i - 1].field
                            ? t("oder", "or")
                            : t("und", "and")}
                        </span>
                      )}
                      <span className="ruleChip">
                        <button
                          className="plain"
                          aria-label={filterAction(!exclude, text)}
                          title={filterAction(!exclude)}
                          onClick={() =>
                            replace(rule, { ...rule, exclude: !exclude })
                          }
                        >
                          {exclude ? <Subtract16Regular /> : <Add16Regular />}
                        </button>
                        <button
                          className="plain ruleValue"
                          title={text}
                          aria-label={t(`${text} bearbeiten`, `Edit ${text}`)}
                          onClick={() => showEditor(rule)}
                        >
                          {name && (
                            <>
                              <span className="ruleField">{name}</span>
                              {" · "}
                            </>
                          )}
                          {value}
                        </button>
                        <button
                          className="plain"
                          aria-label={t(`${text} entfernen`, `Remove ${text}`)}
                          title={t("Entfernen", "Remove")}
                          onClick={() => replace(rule)}
                        >
                          <Dismiss16Regular />
                        </button>
                      </span>
                    </span>
                  );
                })}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
