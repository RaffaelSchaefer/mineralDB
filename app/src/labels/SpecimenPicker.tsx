import { useMemo, useState } from "react";
import { Button, Checkbox, Spinner } from "@fluentui/react-components";
import { Checkmark16Regular, Dismiss20Regular } from "@fluentui/react-icons";
import { initial, number, request, useQuery, type LabelRow } from "../api";
import { useResults } from "../Collection";
import { t } from "../i18n";
import { queued, toggleGroup, type Job, type QueueEntry } from "./order";
import { QueueSearch, useListWindow } from "./QueueTools";
import { Modal } from "./UI";

export function SpecimenPicker({
  ids,
  close,
  collection,
  added,
}: {
  ids: number[];
  close: () => void;
  collection: () => void;
  added: (job: Job, firstId: number) => void;
}) {
  const title = t("Stufen hinzufügen", "Add specimens");
  const [query, search] = useState("");
  const [selected, select] = useState<ReadonlySet<number>>(() => new Set());
  const [saving, save] = useState(false);
  const [error, fail] = useState("");
  const filter = useMemo(() => ({ ...initial, q: query.trim() }), [query]);
  const { data: matches, error: searchError } = useResults(filter, 0, true, 0);
  const existing = useMemo(() => new Set(ids), [ids]);
  const available = useMemo(
    () => matches?.filter((id) => !existing.has(id)) ?? [],
    [matches, existing],
  );
  const list = useListWindow(matches?.length ?? 0, -1, query);
  const visible = matches?.slice(list.start, list.end);
  const { data: rows, error: rowError } = useQuery<LabelRow[]>(
    "labelRows",
    visible?.length ? { ids: visible } : null,
  );
  const all = available.length > 0 && available.every((id) => selected.has(id));
  const issue = searchError || rowError;
  async function add() {
    if (saving || !selected.size) return;
    save(true);
    fail("");
    try {
      const entries = [...selected];
      await request("changeLabelQueue", { ids: entries, remove: false });
      const job = queued(await request<QueueEntry[]>("labelQueue"));
      added(job, entries[0]);
    } catch (reason) {
      fail(String(reason));
      save(false);
    }
  }
  return (
    <Modal
      label={title}
      className="confirm specimenPicker"
      close={() => {
        if (!saving) close();
      }}
    >
      <div className="pickerTitle">
        <h2>{title}</h2>
        <Button
          appearance="subtle"
          disabled={saving}
          icon={<Dismiss20Regular />}
          aria-label={t("Schließen", "Close")}
          onClick={close}
        />
      </div>
      <QueueSearch
        label={t("Sammlung durchsuchen", "Search collection")}
        value={query}
        change={search}
        enter={() => {
          if (available.length === 1 && !saving)
            select(toggleGroup(selected, available));
        }}
      />
      <div className="pickerSummary">
        <Checkbox
          label={t("Alle Treffer", "All results")}
          checked={
            all || (available.some((id) => selected.has(id)) ? "mixed" : false)
          }
          disabled={!available.length || saving || !!issue}
          onChange={() => select(toggleGroup(selected, available))}
        />
        <output>
          {matches &&
            t(
              `${number(available.length)} von ${number(matches.length)} verfügbar`,
              `${number(available.length)} of ${number(matches.length)} available`,
            )}
        </output>
      </div>
      <div className="pickerRows scroll" ref={list.ref} onScroll={list.scroll}>
        {issue ? (
          <div role="alert">{issue}</div>
        ) : !matches ? (
          <Spinner size="small" />
        ) : !matches.length ? (
          <p>
            {query.trim()
              ? t(
                  "Keine Treffer. Versuche eine andere Nummer oder einen anderen Mineralnamen.",
                  "No matches. Try a different number or mineral name.",
                )
              : t(
                  "Lege zuerst eine Stufe in der Sammlung an.",
                  "Add a specimen to your collection first.",
                )}
          </p>
        ) : (
          <ul
            style={list.style}
            aria-label={t("Suchergebnisse", "Search results")}
          >
            {rows?.map(({ id, mineral, code, place }, i) => {
              const inJob = existing.has(id);
              return (
                <li
                  key={id}
                  style={list.rowStyle}
                  aria-posinset={list.start + i + 1}
                  aria-setsize={matches.length}
                >
                  <Checkbox
                    disabled={inJob || saving}
                    checked={inJob || selected.has(id)}
                    onChange={() => select(toggleGroup(selected, [id]))}
                    label={
                      <span className="pickerItem">
                        <span>
                          <strong>
                            {mineral || t("Ohne Namen", "Unnamed")}
                          </strong>{" "}
                          <span>{code || t("Ohne Nummer", "No number")}</span>
                        </span>
                        {place && <span title={place}>{place}</span>}
                      </span>
                    }
                  />
                  {inJob && (
                    <small>
                      <Checkmark16Regular />
                      {t("Im Auftrag", "In job")}
                    </small>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </div>
      {error && <small role="alert">{error}</small>}
      <div className="pickerActions">
        {selected.size ? (
          <Button
            appearance="subtle"
            disabled={saving}
            onClick={() => select(new Set())}
          >
            {t("Auswahl aufheben", "Deselect all")}
          </Button>
        ) : (
          <Button appearance="subtle" disabled={saving} onClick={collection}>
            {t("In Sammlung filtern", "Filter in Collection")}
          </Button>
        )}
        <Button disabled={saving} onClick={close}>
          {t("Abbrechen", "Cancel")}
        </Button>
        <Button
          appearance="primary"
          disabled={!selected.size || saving}
          onClick={add}
        >
          {selected.size === 1
            ? t("1 Stufe hinzufügen", "Add 1 specimen")
            : t(
                `${number(selected.size)} Stufen hinzufügen`,
                `Add ${number(selected.size)} specimens`,
              )}
        </Button>
      </div>
    </Modal>
  );
}
