import { t } from "../i18n.ts";
import { useMemo, useState, type KeyboardEvent } from "react";
import {
  Button,
  Checkbox,
  Menu,
  MenuDivider,
  MenuItem,
  MenuList,
  MenuPopover,
  MenuTrigger,
} from "@fluentui/react-components";
import {
  Add20Regular,
  ArrowReset20Regular,
  Checkmark16Regular,
  ChevronDown16Regular,
  Delete20Regular,
  Dismiss16Regular,
  Edit20Regular,
  MoreHorizontal20Regular,
} from "@fluentui/react-icons";
import { number } from "../api";
import {
  formats,
  queueMatches,
  sameSize,
  toggleGroup,
  type Job,
  type Size,
} from "./order";
import { mm } from "./Controls";
import { type Sheet } from "./sheet";
import { CustomSize } from "./SizeDialog";
import { QueueSearch, useListWindow } from "./QueueTools";
import "./size-list.css";

type Props = {
  job: Job;
  sheet: Sheet;
  sizes: ReadonlyMap<number, Size>;
  savedSizes: Size[];
  manual: boolean;
  writing: boolean;
  assign: (ids: number[], size: Size | null) => void;
  remove: (ids: number[]) => void;
  add: () => void;
  reset: () => void;
  active: number;
  focus: (index: number) => void;
};

function dimensions(size: Size) {
  return mm(size.width) + " × " + mm(size.height);
}

function SizeMenu({
  label,
  size,
  assigned,
  sheet,
  choices,
  disabled,
  choose,
  custom,
}: {
  label: string;
  size?: Size;
  assigned?: boolean;
  sheet: Sheet;
  choices: Size[];
  disabled: boolean;
  choose: (value: Size | null) => void;
  custom: () => void;
}) {
  return (
    <Menu>
      <MenuTrigger disableButtonEnhancement>
        <button
          type="button"
          className="plain sizeChoice"
          aria-label={label}
          title={label}
          disabled={disabled}
        >
          <span>{size ? dimensions(size) : t("Größe", "Size")}</span>
          <ChevronDown16Regular />
        </button>
      </MenuTrigger>
      <MenuPopover>
        <MenuList>
          {choices.map((item, i) => (
            <MenuItem
              key={i}
              icon={
                assigned && size && sameSize(size, item) ? (
                  <Checkmark16Regular />
                ) : undefined
              }
              secondaryContent={i < 3 ? <kbd>{i + 1}</kbd> : undefined}
              onClick={() => choose(item)}
            >
              {dimensions(item)} mm
            </MenuItem>
          ))}
          <MenuItem icon={<Edit20Regular />} onClick={custom}>
            {t("Eigene Maße …", "Custom dimensions …")}
          </MenuItem>
          <MenuDivider />
          <MenuItem
            icon={
              size && !assigned ? (
                <Checkmark16Regular />
              ) : (
                <ArrowReset20Regular />
              )
            }
            onClick={() => choose(null)}
          >
            {t("Standardgröße", "Default size")} ({dimensions(sheet)} mm)
          </MenuItem>
        </MenuList>
      </MenuPopover>
    </Menu>
  );
}

export function SizeList({
  job,
  sheet,
  sizes,
  savedSizes,
  manual,
  writing,
  assign,
  remove,
  add,
  reset,
  active,
  focus,
}: Props) {
  const { ids, rows } = job;
  const [picked, pick] = useState<ReadonlySet<number>>(() => new Set());
  const [query, search] = useState("");
  const [custom, edit] = useState<{
    ids: number[];
    size: Size;
    name: string;
  }>();
  const choices = formats(savedSizes);
  const count = picked.size;
  const filtered = !!query.trim();
  const matches = useMemo(() => queueMatches(rows, query), [rows, query]);
  const shown = useMemo(
    () => (filtered ? matches.map((i) => ids[i]) : ids),
    [matches, ids, filtered],
  );
  const all = shown.length > 0 && shown.every((id) => picked.has(id));
  const visiblePosition = filtered ? matches.indexOf(active) : active;
  const list = useListWindow(matches.length, visiblePosition, query);
  const [lastActive, setLastActive] = useState(active);
  const activeOutside = filtered && visiblePosition === -1;
  if (lastActive !== active) {
    setLastActive(active);
    if (activeOutside) search("");
  }
  function navigate(position: number) {
    const index = matches[position];
    if (index === undefined) return;
    focus(index);
    requestAnimationFrame(() =>
      list.ref.current
        ?.querySelector<HTMLButtonElement>(
          '[data-index="' + index + '"] .queueName',
        )
        ?.focus({ preventScroll: true }),
    );
  }
  function shortcut(event: KeyboardEvent<HTMLElement>) {
    if (
      event.altKey ||
      event.metaKey ||
      event.ctrlKey ||
      event.shiftKey ||
      event.nativeEvent.isComposing
    )
      return;
    const target = event.target;
    if (!(target instanceof HTMLElement)) return;
    const row = target.closest<HTMLElement>("[data-index]");
    const index = row ? Number(row.dataset.index) : active;
    if (row && (event.key === "ArrowUp" || event.key === "ArrowDown")) {
      event.preventDefault();
      navigate(matches.indexOf(index) + (event.key === "ArrowDown" ? 1 : -1));
    }
    if (row && (event.key === "Home" || event.key === "End")) {
      event.preventDefault();
      navigate(event.key === "Home" ? 0 : matches.length - 1);
    }
    if (
      manual ||
      writing ||
      !["1", "2", "3"].includes(event.key) ||
      (!row && !count)
    )
      return;
    event.preventDefault();
    if (!count) focus(index);
    assign(count ? [...picked] : [ids[index]], choices[Number(event.key) - 1]);
  }
  const keys = {
    onKeyDown: shortcut,
    "aria-keyshortcuts": manual ? undefined : "1 2 3",
  };
  return (
    <div className="sizeList" aria-busy={writing}>
      <div className="queueHeading">
        <h2>{t("Stufen", "Specimens")}</h2>
        <Button
          size="small"
          appearance="subtle"
          icon={<Add20Regular />}
          disabled={writing}
          aria-label={t("Stufen hinzufügen", "Add specimens")}
          onClick={add}
        >
          {t("Hinzufügen", "Add")}
        </Button>
      </div>
      <QueueSearch
        label={t("Mineral oder Nummer", "Mineral or number")}
        value={query}
        change={search}
        enter={() => navigate(0)}
      />
      <div className="sizeBatch" data-selection={count > 0 || undefined}>
        <Checkbox
          {...keys}
          checked={
            all ||
            (count && shown.some((id) => picked.has(id)) ? "mixed" : false)
          }
          disabled={!matches.length}
          aria-label={
            filtered
              ? t("Alle Treffer markieren", "Select all results")
              : t(
                  "Alle Stufen im Auftrag markieren",
                  "Select all specimens in job",
                )
          }
          onChange={() => pick(toggleGroup(picked, shown))}
        />
        {count ? (
          <>
            <output>
              {t(`${number(count)} markiert`, `${number(count)} selected`)}
            </output>
            {!manual && (
              <SizeMenu
                label={t(
                  "Größe für markierte Stufen",
                  "Size for selected specimens",
                )}
                sheet={sheet}
                choices={choices}
                disabled={writing}
                choose={(size) => assign([...picked], size)}
                custom={() =>
                  edit({
                    ids: [...picked],
                    size: sheet,
                    name: t(
                      `${number(count)} markierte Stufen`,
                      `${number(count)} selected specimens`,
                    ),
                  })
                }
              />
            )}
            <Button
              size="small"
              appearance="subtle"
              icon={<Delete20Regular />}
              disabled={writing}
              aria-label={t("Markierte entfernen", "Remove selected")}
              title={t("Markierte entfernen", "Remove selected")}
              onClick={() => remove([...picked])}
            />
            <Button
              size="small"
              appearance="subtle"
              icon={<Dismiss16Regular />}
              aria-label={t("Auswahl aufheben", "Deselect all")}
              title={t("Auswahl aufheben", "Deselect all")}
              onClick={() => pick(new Set())}
            />
          </>
        ) : (
          <>
            <output>
              {filtered
                ? t(
                    `${number(matches.length)} Treffer`,
                    `${number(matches.length)} matches`,
                  )
                : t("Alle", "All") + " (" + number(ids.length) + ")"}
            </output>
            <span>{t("Maße (mm)", "Size (mm)")}</span>
            <Menu>
              <MenuTrigger disableButtonEnhancement>
                <Button
                  size="small"
                  appearance="subtle"
                  icon={<MoreHorizontal20Regular />}
                  aria-label={t("Listenoptionen", "List options")}
                  title={t("Listenoptionen", "List options")}
                />
              </MenuTrigger>
              <MenuPopover>
                <MenuList>
                  {!manual && (
                    <MenuItem
                      icon={<ArrowReset20Regular />}
                      disabled={writing || !sizes.size}
                      onClick={reset}
                    >
                      {t("Alle Größen zurücksetzen", "Reset all sizes")}
                    </MenuItem>
                  )}
                  <MenuItem
                    icon={<Delete20Regular />}
                    disabled={writing}
                    onClick={() => remove(ids)}
                  >
                    {t("Liste leeren", "Clear list")}
                  </MenuItem>
                </MenuList>
              </MenuPopover>
            </Menu>
          </>
        )}
      </div>
      <div className="queueRows scroll" ref={list.ref} onScroll={list.scroll}>
        {matches.length === 0 ? (
          <div className="noQueueMatches">
            <p>
              {t(
                "Keine passende Stufe im Auftrag.",
                "No matching specimen in the job.",
              )}
            </p>
            <Button onClick={() => search("")}>
              {t("Alle anzeigen", "Show all")}
            </Button>
          </div>
        ) : (
          <ul
            style={list.style}
            aria-label={t(
              "Etikettengrößen je Stufe",
              "Label sizes by specimen",
            )}
          >
            {matches.slice(list.start, list.end).map((index, i) => {
              const { id, mineral, code } = rows[index];
              const selected = index === active;
              const size = sizes.get(index) ?? sheet;
              const name =
                (mineral || t("Ohne Namen", "Unnamed")) +
                " · " +
                (code || t("Ohne Nummer", "No number"));
              const dim = dimensions(size) + " mm";
              const sizeTitle =
                (sizes.has(index)
                  ? t("Eigene Größe für ", "Assigned size for ")
                  : t("Standardgröße für ", "Default size for ")) +
                name +
                " · " +
                dim;
              return (
                <li
                  key={id}
                  style={list.rowStyle}
                  data-index={index}
                  data-assigned={sizes.has(index) || undefined}
                  aria-posinset={list.start + i + 1}
                  aria-setsize={matches.length}
                  aria-current={selected ? "true" : undefined}
                >
                  <Checkbox
                    {...keys}
                    checked={picked.has(id)}
                    aria-label={t("Markieren", "Select") + " · " + name}
                    onChange={() => {
                      pick(toggleGroup(picked, [id]));
                      focus(index);
                    }}
                  />
                  <button
                    type="button"
                    className="plain queueName"
                    onMouseEnter={({ currentTarget }) => {
                      const clipped = Array.from(currentTarget.children).some(
                        (part) => part.scrollWidth > part.clientWidth,
                      );
                      currentTarget.title = clipped ? name : "";
                    }}
                    {...keys}
                    onClick={() => focus(index)}
                  >
                    <strong>{mineral || t("Ohne Namen", "Unnamed")}</strong>
                    <span>{code || t("Ohne Nummer", "No number")}</span>
                  </button>
                  {manual ? (
                    <span className="fixedSize" title={dim}>
                      {dimensions(size)}
                    </span>
                  ) : (
                    <SizeMenu
                      label={sizeTitle}
                      assigned={sizes.has(index)}
                      size={size}
                      choices={choices}
                      sheet={sheet}
                      disabled={writing}
                      choose={(next) => {
                        focus(index);
                        assign([id], next);
                      }}
                      custom={() => {
                        focus(index);
                        edit({ ids: [id], size, name });
                      }}
                    />
                  )}
                  <button
                    type="button"
                    className="plain removeEntry"
                    disabled={writing}
                    aria-label={t("Entfernen", "Remove") + " · " + name}
                    title={t(
                      "Aus der Etikettenliste entfernen",
                      "Remove from the label list",
                    )}
                    onClick={() => remove([id])}
                  >
                    <Dismiss16Regular />
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>
      {(filtered || count > 0) && (
        <div className="queueFooter">
          {t(
            "Gedruckt wird der gesamte Auftrag.",
            "All labels in this job will print.",
          )}
        </div>
      )}
      {custom && (
        <CustomSize
          size={custom.size}
          name={custom.name}
          close={() => edit(undefined)}
          apply={(size) => {
            assign(custom.ids, size);
            edit(undefined);
          }}
        />
      )}
    </div>
  );
}
