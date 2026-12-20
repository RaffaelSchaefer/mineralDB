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
import { useQuery, type Filter, type Meta } from "./api";
import { highlight } from "./Highlight";
import { matchTerms } from "./matches";
import {
  acceptSearch,
  editRule,
  isTextField,
  parseSearch,
  type Rule,
  type Search,
  type SearchField,
} from "./search";
import "./search.css";

const labels = {
  text: "Volltext",
  mineral: "Mineral",
  companions: "Paragenese",
  form: "Ausprägung",
  country: "Land",
  kind: "Erwerbsart",
  place: "Fundort",
};
const fields = Object.keys(labels) as SearchField[];
const missing = "Ohne Angabe";
type Choice = { field: SearchField; value: string; name: string };
type Editor = { field: SearchField; term: string; original?: Rule };
type Props = {
  search: Filter;
  meta: Meta;
  change: (next: Search) => void;
  setHasPhoto: (hasPhoto: boolean | null) => void;
  reset: () => void;
};

function options(meta: Meta) {
  const countries = [
    ...new Set(meta.places.map((p) => p.country).filter(Boolean)),
  ].sort((a, b) => a.localeCompare(b, "de"));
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
  for (const field of fields) {
    if (field !== "text")
      values[field].push({ field, value: "", name: missing });
  }
  for (const [name] of meta.minerals)
    values.mineral.push({ field: "mineral", value: name, name });
  for (const name of countries)
    values.country.push({ field: "country", value: name, name });
  for (const name of ["Eigenfund", "Kauf", "Tausch"])
    values.kind.push({ field: "kind", value: name, name });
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

export function SearchControls({
  search,
  meta,
  change,
  setHasPhoto,
  reset,
}: Props) {
  const root = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const editInput = useRef<HTMLInputElement>(null);
  const [suggest, setSuggest] = useState(false);
  const [editor, setEditor] = useState<Editor>();
  const open = !!editor || suggest;
  const { q, rules, hasPhoto } = search;
  const parsed = useMemo(() => parseSearch(q), [q]);
  const { values, places } = useMemo(() => options(meta), [meta]);
  const term = editor ? editor.term.trim() : parsed.value;
  const matchTerm = useMemo(() => matchTerms([term]), [term]);
  const { data: suggestions } = useQuery<string[]>(
    "filterValues",
    editor && (editor.field === "companions" || editor.field === "form")
      ? { field: editor.field, term }
      : null,
    0,
    term ? 125 : 0,
  );
  const choices = useMemo(() => {
    if (!open) return [];
    const results: Choice[] = [];
    for (const field of editor ? [editor.field] : fields) {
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
  }, [open, editor, term, values, suggestions]);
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
    if (!rule.value) return missing;
    return rule.field === "place"
      ? (places.get(rule.value) ?? "Fundort #" + rule.value)
      : rule.value;
  }
  function showEditor(original?: Rule) {
    setSuggest(false);
    setEditor({
      original,
      field: original?.field ?? "mineral",
      term: original?.value ? nameOf(original) : "",
    });
  }
  function replace(original?: Rule, next?: Rule) {
    change(editRule(search, original, next));
    focusSearch();
  }
  function choose({ field, value }: Choice, exclude: boolean) {
    const rule = { field, value, exclude };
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
          if (term && choices[0]) choose(choices[0], minus);
        } else if (parsed.pending) setSuggest(true);
        else {
          if (parsed.start >= 0) change(acceptSearch(search));
          close();
        }
      } else if (e.key === "ArrowDown") {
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
          aria-label="Sammlung durchsuchen"
          placeholder={
            rules.length
              ? "Weitere Begriffe …"
              : "Nummer, Mineral, Fundort … oder + Silber − Quarz"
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
        {!search.photos && (
          <Select
            aria-label="Hat Foto"
            title="Nach verknüpften Fotos filtern"
            value={hasPhoto === null ? "" : String(hasPhoto)}
            onFocus={close}
            onChange={(e) => {
              const value = e.target.value;
              setHasPhoto(value === "" ? null : value === "true");
            }}
          >
            <option value="">Mit und ohne Foto</option>
            <option value="true">Mit Foto</option>
            <option value="false">Ohne Foto</option>
          </Select>
        )}
        <Button
          icon={<Filter20Regular />}
          aria-expanded={editing}
          onClick={() => (editor ? focusSearch() : showEditor())}
        >
          Filter hinzufügen
        </Button>
        {(rules.length > 0 || q.trim() || hasPhoto !== null) && (
          <Button
            appearance="subtle"
            onClick={() => {
              reset();
              focusSearch();
            }}
          >
            Alles zurücksetzen
          </Button>
        )}
        {open && (
          <fieldset
            className={"searchPicker" + (editor ? " editing" : "")}
            aria-label={editor ? "Filter bearbeiten" : "Suchvorschläge"}
          >
            <div className="pickerTop">
              {editor ? (
                <>
                  <Select
                    aria-label="Filterfeld"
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
                    {fields.map((field) => (
                      <option key={field} value={field}>
                        {labels[field]}
                      </option>
                    ))}
                  </Select>
                  <Input
                    ref={editInput}
                    aria-label="Filterwert"
                    placeholder={
                      isTextField(editor.field)
                        ? "Enthaltenen Text eingeben"
                        : "Wert suchen …"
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
                      ? "Wert ausschließen"
                      : "Wert einschließen"
                    : parsed.start >= 0
                      ? "Enter übernimmt die Filter"
                      : "Als Filter übernehmen"}
                </span>
              )}
              <Button
                size="small"
                appearance="subtle"
                icon={<Dismiss16Regular />}
                aria-label="Auswahl schließen"
                onClick={focusSearch}
              />
            </div>
            <div
              id="searchChoices"
              className="searchChoices"
              key={editor?.field}
            >
              {choices.map((c) => {
                const prefix =
                  labels[c.field] +
                  (!c.value
                    ? " · "
                    : isTextField(c.field)
                      ? " enthält "
                      : " ist ");
                const title = prefix + c.name;
                return (
                  <div className="searchChoice" key={c.field + ":" + c.value}>
                    <span title={title}>
                      <span className="choiceLabel">{prefix}</span>
                      {highlight(c.name, matchTerm(c.name))}
                    </span>
                    <Button
                      size="small"
                      appearance="subtle"
                      icon={<Add16Regular />}
                      className={"positive" + (!minus ? " preferred" : "")}
                      aria-label={title + " einschließen"}
                      onClick={() => choose(c, false)}
                    >
                      Einschließen
                    </Button>
                    <Button
                      size="small"
                      appearance="subtle"
                      icon={<Subtract16Regular />}
                      className={"negative" + (minus ? " preferred" : "")}
                      aria-label={title + " ausschließen"}
                      onClick={() => choose(c, true)}
                    >
                      Ausschließen
                    </Button>
                  </div>
                );
              })}
              {!choices.length && (
                <div className="noChoice">
                  {term
                    ? "Kein passender Wert in der Sammlung."
                    : "Schlagwort eingeben"}
                </div>
              )}
            </div>
          </fieldset>
        )}
      </div>
      {!!rules.length && (
        <div className="activeRules">
          {[false, true].map((exclude) => {
            const group = fields.flatMap((field) =>
              rules.filter((r) => r.field === field && r.exclude === exclude),
            );
            if (!group.length) return null;
            return (
              <div
                className={"ruleRow" + (exclude ? " negative" : "")}
                key={String(exclude)}
              >
                <span className="ruleLabel">
                  {exclude ? "Ausschließen" : "Einschließen"}
                </span>
                {group.map((rule, i) => {
                  const text =
                    (rule.field === "text" ? "" : labels[rule.field] + " · ") +
                    nameOf(rule);
                  return (
                    <span
                      className="ruleItem"
                      key={rule.field + ":" + rule.value}
                    >
                      {i > 0 && !exclude && (
                        <span className="joiner">
                          {rule.field === group[i - 1].field ? "oder" : "und"}
                        </span>
                      )}
                      <span className="ruleChip">
                        <button
                          className="plain"
                          aria-label={
                            text + (exclude ? " einschließen" : " ausschließen")
                          }
                          title={exclude ? "Einschließen" : "Ausschließen"}
                          onClick={() =>
                            replace(rule, { ...rule, exclude: !exclude })
                          }
                        >
                          {exclude ? <Subtract16Regular /> : <Add16Regular />}
                        </button>
                        <button
                          className="plain ruleValue"
                          title={text}
                          aria-label={text + " bearbeiten"}
                          onClick={() => showEditor(rule)}
                        >
                          {text}
                        </button>
                        <button
                          className="plain"
                          aria-label={text + " entfernen"}
                          title="Entfernen"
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
