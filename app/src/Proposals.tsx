import {
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type MouseEvent,
} from "react";
import {
  Button,
  Menu,
  MenuButton,
  MenuItem,
  MenuList,
  MenuPopover,
  MenuTrigger,
  SearchBox,
  Spinner,
  Tab,
  TabList,
} from "@fluentui/react-components";
import {
  Add20Regular,
  Checkmark20Regular,
  ChevronLeft20Regular,
  ChevronRight20Regular,
  Dismiss20Regular,
  Edit20Regular,
  Location20Regular,
  Settings20Regular,
  SearchRegular,
  PaintBrush20Regular,
  Print20Regular,
  Warning16Regular,
  Warning20Regular,
} from "@fluentui/react-icons";
import {
  number,
  request,
  useQuery,
  type Meta,
  type Notice,
  type Place,
} from "./api";
import { localizeError, t } from "./i18n";
import { Confirm } from "./shared";
import { ProposalDetail, specimen } from "./ProposalDetail";
import { specimens } from "./PlaceResults";
import {
  acceptLabel,
  batch,
  needsReview,
  reviewGroups,
  reviewPosition,
  type Entry,
  type ReviewView,
} from "./proposalReview";
import "./proposals.css";

function count(n: number) {
  return (
    number(n) +
    " " +
    (n === 1 ? t("Vorschlag", "suggestion") : t("Vorschläge", "suggestions"))
  );
}

function Summary({ entry }: { entry: Entry }) {
  if (entry.error !== undefined)
    return (
      <>
        <Warning20Regular className="reviewWarning" />
        <span>
          <strong>{t("Nicht verfügbar", "Unavailable")}</strong>
          <small>{localizeError(entry.error)}</small>
        </span>
      </>
    );
  if ("locality" in entry) {
    const { before, stale } = entry.locality;
    return (
      <>
        <Location20Regular />
        <span>
          <span className="reviewItemTitle">
            <strong>{before.name}</strong>
          </span>
          <small>
            {t("Fundort", "Locality")} · {specimens(before.specimens)}
          </small>
        </span>
        {stale && (
          <Warning16Regular
            className="reviewWarning"
            aria-label={t("Veraltet", "Outdated")}
          />
        )}
      </>
    );
  }
  if ("print" in entry || "design" in entry) {
    const printing = "print" in entry;
    const design = printing ? entry.print.layout.design : entry.design.design;
    return (
      <>
        {printing ? <Print20Regular /> : <PaintBrush20Regular />}
        <span>
          <span className="reviewItemTitle">
            <strong>{design.name}</strong>
          </span>
          <small>
            {printing
              ? t("Druckauftrag", "Print job")
              : t("Etikettendesign", "Label design")}
          </small>
        </span>
      </>
    );
  }
  const { mineral, code, place } = specimen(entry);
  const isNew = entry.id === null;
  const warning = needsReview(entry);
  const label = isNew
    ? t("Neue Stufe", "New specimen")
    : t("Änderung", "Change");
  return (
    <>
      {isNew ? (
        <Add20Regular aria-label={label} />
      ) : (
        <Edit20Regular aria-label={label} />
      )}
      <span>
        <span className="reviewItemTitle">
          <strong>{mineral || t("Ohne Namen", "Unnamed")}</strong>
          {code && <span>{code}</span>}
        </span>
        <small>
          {place || entry.after.place || t("Ohne Fundort", "No locality")}
        </small>
      </span>
      {warning && (
        <Warning16Regular
          className="reviewWarning"
          aria-label={t("Einzeln prüfen", "Review individually")}
        />
      )}
    </>
  );
}

function ReviewList({
  entries,
  index,
  select,
}: {
  entries: Entry[];
  index: number;
  select: (position: number) => void;
}) {
  const selected = useRef<HTMLLabelElement>(null);
  const current = entries[index].name;
  useLayoutEffect(() => {
    selected.current?.scrollIntoView({ block: "nearest" });
  }, [index, current]);
  return (
    <div
      className="proposalList scroll"
      role="radiogroup"
      aria-label={t("Vorschläge", "Suggestions")}
    >
      {entries.map((entry, i) => (
        <label key={entry.name} ref={i === index ? selected : undefined}>
          <input
            type="radio"
            name="proposal"
            value={entry.name}
            checked={i === index}
            onChange={() => select(i)}
          />
          <Summary entry={entry} />
        </label>
      ))}
    </div>
  );
}

type Props = {
  meta: Meta;
  showSystem: boolean;
  settings: () => void;
  revision: string;
  view?: ReviewView;
  setView: (view: ReviewView) => void;
  open: (id: number) => void;
  related: (target: Place | string) => void;
  refresh: () => void;
  notify: Notice;
};

export default function Proposals({
  meta,
  showSystem,
  settings,
  revision,
  view = { filter: "all", query: "" },
  setView,
  open,
  related,
  refresh,
  notify,
}: Props) {
  const { data: entries, error } = useQuery<Entry[]>(
    "proposals",
    {},
    0,
    0,
    revision,
  );
  const [working, setBusy] = useState(false);
  // Bis die Liste neu geladen ist, zeigt sie den Stand vor der letzten Aktion.
  const [outdated, setOutdated] = useState<Entry[]>();
  const shown = useRef(entries);
  useEffect(() => {
    shown.current = entries;
  }, [entries]);
  const busy = working || (!!entries && entries === outdated);
  const [confirm, setConfirm] = useState<ReturnType<typeof batch>>();
  const search = useRef<HTMLInputElement>(null);
  const { filter, query, name } = view;
  const groups = useMemo(
    () => reviewGroups(entries ?? [], query),
    [entries, query],
  );
  const visible = groups[filter];
  const index = reviewPosition(visible, name);
  const entry = visible[index];
  const accept = entry && acceptLabel(entry);
  const ready = batch(visible, "accept");
  const tabs = {
    all: t("Alle", "All"),
    new: t("Neue Stufen", "New specimens"),
    edit: t("Geänderte Stufen", "Specimen changes"),
    localities: t("Fundorte", "Localities"),
    labels: t("Etiketten", "Labels"),
    warning: t("Einzeln prüfen", "Needs review"),
  };
  const select = (i: number) => setView({ ...view, name: visible[i].name });
  useEffect(() => {
    function focusSearch(e: KeyboardEvent) {
      if (
        (e.ctrlKey || e.metaKey) &&
        e.key.toLowerCase() === "f" &&
        !e.altKey &&
        !e.shiftKey &&
        !e.isComposing &&
        !e.defaultPrevented &&
        search.current &&
        !document.querySelector("dialog[open]")
      ) {
        e.preventDefault();
        search.current.focus();
        search.current.select();
      }
    }
    window.addEventListener("keydown", focusSearch);
    return () => window.removeEventListener("keydown", focusSearch);
  }, []);

  async function run(
    { action, names }: Pick<ReturnType<typeof batch>, "action" | "names">,
    confirmed = false,
  ) {
    setConfirm(undefined);
    setBusy(true);
    try {
      if (action === "accept") {
        const { accepted, left } = await request<{
          accepted: number;
          left: number;
        }>("acceptProposals", { names, confirmed });
        if (left && confirmed && "locality" in entry) {
          notify(
            t(
              "Der Fundort hat sich geändert. Der Vorschlag bleibt offen.",
              "The locality has changed. The suggestion remains pending.",
            ),
            true,
          );
          return;
        }
        notify(
          count(accepted) +
            t(" übernommen.", " accepted.") +
            (left
              ? t(
                  ` Bitte ${count(left)} einzeln prüfen.`,
                  ` Review ${count(left)} individually.`,
                )
              : ""),
        );
      } else {
        await request("discardProposals", { names });
        notify(count(names.length) + t(" verworfen.", " discarded."));
      }
    } catch (e) {
      notify(String(e), true);
    } finally {
      setOutdated(shown.current);
      refresh();
      setBusy(false);
    }
  }

  // Nach dem Weiterrücken darf ein Doppelklick keinen zweiten Vorschlag erledigen.
  function single(action: "accept" | "discard") {
    return (event: MouseEvent) => {
      if (event.detail < 2)
        void run(
          { action, names: [entry.name] },
          "design" in entry || "locality" in entry || needsReview(entry),
        );
    };
  }

  const title = t("KI-Vorschläge", "AI suggestions");
  if (!entries?.length)
    return (
      <section className="collection">
        <h1>{title}</h1>
        {error ? (
          <div className="empty" role="alert">
            {error}
            <Button onClick={refresh}>
              {t("Erneut versuchen", "Try again")}
            </Button>
          </div>
        ) : !entries ? (
          <Spinner
            label={t("Vorschläge werden geladen …", "Loading suggestions…")}
          />
        ) : (
          <div className="empty proposalsEmpty">
            <img src="/crystal-journey.svg" alt="" width="68" height="68" />
            <h2>{t("Keine offenen Vorschläge", "No pending suggestions")}</h2>
            <p>
              {meta.mcp.access === "suggest"
                ? t(
                    "Hier prüfst du Vorschläge deines KI-Assistenten für Stufen, Fundorte, Etikettendesigns und Druckaufträge.",
                    "Review your AI assistant’s suggestions for specimens, localities, label designs and print jobs here.",
                  )
                : t(
                    "Wähle „Lesen und vorschlagen“, um neue Vorschläge zu erhalten.",
                    "Choose “Read and suggest” to receive new suggestions.",
                  )}
            </p>
            <Button icon={<Settings20Regular />} onClick={settings}>
              {t("KI-Zugriff einrichten", "Set up AI access")}
            </Button>
          </div>
        )}
      </section>
    );

  return (
    <section className="proposals" aria-labelledby="review-title">
      <div className="reviewHeader">
        <h1 id="review-title">{title}</h1>
        <SearchBox
          input={{ ref: search }}
          value={query}
          aria-label={t("Vorschläge durchsuchen", "Search suggestions")}
          placeholder={t(
            "Mineral, Nr., Fundort, Design",
            "Mineral, no., locality, design",
          )}
          dismiss={{ "aria-label": t("Suche löschen", "Clear search") }}
          onChange={(_, d) => setView({ filter, query: d.value })}
          onKeyDown={(e) => {
            if (e.key === "Escape" && query && !e.nativeEvent.isComposing) {
              e.preventDefault();
              setView({ filter, query: "" });
            }
          }}
        />
        <Menu>
          <MenuTrigger disableButtonEnhancement>
            <MenuButton disabled={busy || visible.length < 2}>
              {t("Sammelaktionen", "Bulk actions")}
            </MenuButton>
          </MenuTrigger>
          <MenuPopover>
            <MenuList>
              <MenuItem
                icon={<Checkmark20Regular />}
                disabled={!ready.names.length}
                onClick={() => setConfirm(ready)}
              >
                {t(
                  `${count(ready.names.length)} übernehmen`,
                  `Accept ${count(ready.names.length)}`,
                )}
              </MenuItem>
              <MenuItem
                icon={<Dismiss20Regular />}
                onClick={() => setConfirm(batch(visible, "discard"))}
              >
                {t(
                  `${count(visible.length)} verwerfen`,
                  `Discard ${count(visible.length)}`,
                )}
              </MenuItem>
            </MenuList>
          </MenuPopover>
        </Menu>
      </div>
      <TabList
        className="reviewFilters"
        aria-label={t("Vorschläge filtern", "Filter suggestions")}
        selectedValue={filter}
        onTabSelect={(_, d) =>
          setView({ query, filter: d.value as ReviewView["filter"] })
        }
      >
        {(Object.keys(tabs) as ReviewView["filter"][]).map((key) => (
          <Tab
            key={key}
            value={key}
            id={"review-tab-" + key}
            aria-controls="review-panel"
            icon={key === "warning" ? <Warning16Regular /> : undefined}
          >
            {tabs[key]}{" "}
            <span className="reviewCount">{number(groups[key].length)}</span>
          </Tab>
        ))}
      </TabList>
      <div
        id="review-panel"
        role="tabpanel"
        aria-labelledby={"review-tab-" + filter}
        className="reviewPanel"
      >
        {!entry ? (
          <div className="empty">
            <SearchRegular />
            <h2>
              {t("Keine passenden Vorschläge", "No matching suggestions")}
            </h2>
            <Button onClick={() => setView({ filter: "all", query: "" })}>
              {t("Alle Vorschläge anzeigen", "Show all suggestions")}
            </Button>
          </div>
        ) : (
          <>
            <ReviewList entries={visible} index={index} select={select} />
            <div className="proposalInspect">
              <div className="proposalSheet scroll" key={entry.name}>
                <ProposalDetail
                  entry={entry}
                  meta={meta}
                  open={open}
                  related={related}
                  showSystem={showSystem}
                />
              </div>
              <div className="reviewActions">
                <div className="reviewSteps">
                  <Button
                    appearance="subtle"
                    disabled={index === 0}
                    icon={<ChevronLeft20Regular />}
                    aria-label={t(
                      "Vorheriger Vorschlag",
                      "Previous suggestion",
                    )}
                    onClick={() => select(index - 1)}
                  />
                  <output>
                    {number(index + 1)} {t("von", "of")}{" "}
                    {number(visible.length)}
                  </output>
                  <Button
                    appearance="subtle"
                    disabled={index === visible.length - 1}
                    icon={<ChevronRight20Regular />}
                    aria-label={t("Nächster Vorschlag", "Next suggestion")}
                    onClick={() => select(index + 1)}
                  />
                </div>
                <Button
                  icon={<Dismiss20Regular />}
                  disabled={busy}
                  onClick={single("discard")}
                >
                  {"print" in entry
                    ? t("Auftrag entfernen", "Remove job")
                    : t("Verwerfen", "Discard")}
                </Button>
                {accept && (
                  <Button
                    appearance="primary"
                    icon={<Checkmark20Regular />}
                    disabled={busy}
                    onClick={single("accept")}
                  >
                    {accept}
                  </Button>
                )}
              </div>
            </div>
          </>
        )}
      </div>
      {confirm?.action === "accept" && (
        <Confirm
          title={t(
            `${count(confirm.names.length)} übernehmen?`,
            `Accept ${count(confirm.names.length)}?`,
          )}
          text={
            t(
              "Die Änderungen werden in der Sammlung gespeichert. Du kannst sie nicht automatisch rückgängig machen.",
              "These changes will be saved to your collection. You can’t automatically undo them.",
            ) +
            (confirm.skipped
              ? t(
                  " Fundorte, Etiketten und Vorschläge mit Warnhinweis bleiben offen.",
                  " Localities, labels and suggestions with a warning stay open.",
                )
              : "")
          }
          action={t("Übernehmen", "Accept")}
          accept={() => run(confirm)}
          cancel={() => setConfirm(undefined)}
        />
      )}
      {confirm?.action === "discard" && (
        <Confirm
          title={t(
            `${count(confirm.names.length)} verwerfen?`,
            `Discard ${count(confirm.names.length)}?`,
          )}
          text={t(
            "Deine Sammlung bleibt unverändert. Verworfene Vorschläge lassen sich nicht zurückholen.",
            "Your collection stays as it is. Discarded suggestions cannot be recovered.",
          )}
          action={t("Verwerfen", "Discard")}
          accept={() => run(confirm)}
          cancel={() => setConfirm(undefined)}
        />
      )}
    </section>
  );
}
