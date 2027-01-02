import { t, setLanguage, localizeError } from "./i18n";
import {
  lazy,
  Suspense,
  useEffect,
  useEffectEvent,
  useRef,
  useMemo,
  useState,
} from "react";
import { createRoot } from "react-dom/client";
import {
  FluentProvider,
  webLightTheme,
  webDarkTheme,
  Spinner,
  Button,
  MessageBar,
  MessageBarBody,
  MessageBarActions,
  MessageBarTitle,
  CounterBadge,
} from "@fluentui/react-components";
import {
  Navigation20Regular,
  Library20Regular,
  Library20Filled,
  ImageMultiple20Regular,
  ImageMultiple20Filled,
  Map20Regular,
  Map20Filled,
  Delete20Regular,
  Delete20Filled,
  Tag20Regular,
  Tag20Filled,
  BotSparkle20Regular,
  BotSparkle20Filled,
  Bug20Regular,
  Lightbulb20Regular,
  Open16Regular,
  Settings20Regular,
  Settings20Filled,
  ArrowCircleDown20Regular,
  Dismiss16Regular,
  type FluentIcon,
} from "@fluentui/react-icons";
import { invoke, isTauri } from "@tauri-apps/api/core";
import { getCurrentWindow } from "@tauri-apps/api/window";
import {
  initial,
  number,
  request,
  useQuery,
  type Detail,
  type Meta,
  type Page,
  type Prefs,
  type Filter,
  type Place,
} from "./api";
import Collection, { useResults } from "./Collection";
import Trash from "./Trash";
import { countryTotals, locationRule } from "./countries";
import {
  afterDelete,
  labelJob,
  pageEnabled,
  filterHistory,
  mouseDirection,
  resultDirection,
  start,
  syncCustomFields,
  syncSelection,
  travel,
  visit,
  type History,
} from "./navigation";
import { Specimen, Editor } from "./Specimen";
import { Confirm } from "./shared";
import Settings from "./Settings";
import Welcome from "./Welcome";
import ImportWizard from "./ImportWizard";
import Tutorial from "./Tutorial";
import { getPrefs } from "./preferences";
import type { Order } from "./labels/order";
import { migrateDesigns } from "./labels/migrate";
import { TitleBar } from "./TitleBar";
import { UpdateButton, type AvailableUpdate } from "./UpdateButton";
import "./style.css";

const LabelStudio = lazy(() => import("./labels/LabelStudio"));
const Proposals = lazy(() => import("./Proposals"));
const MapPage = lazy(() => import("./MapPage"));
const pages: [Page, FluentIcon, FluentIcon][] = [
  ["Sammlung", Library20Regular, Library20Filled],
  ["Fotos", ImageMultiple20Regular, ImageMultiple20Filled],
  ["Fundstellenkarte", Map20Regular, Map20Filled],
  ["Etiketten", Tag20Regular, Tag20Filled],
  ["KI-Vorschläge", BotSparkle20Regular, BotSparkle20Filled],
  ["Papierkorb", Delete20Regular, Delete20Filled],
];
const appearance = window.matchMedia("(prefers-color-scheme: dark)");
const initialPrefs = getPrefs();
setLanguage(initialPrefs.language);

const pageTitles: Record<Page, string> = {
  Sammlung: "Collection",
  Fotos: "Photos",
  Fundstellenkarte: "Locality map",
  Etiketten: "Labels",
  "KI-Vorschläge": "AI suggestions",
  Papierkorb: "Trash",
  Einstellungen: "Settings",
};
function pageTitle(name: Page) {
  return t(name, pageTitles[name]);
}

function App() {
  const [order, keepOrder] = useState<Order>();
  const [collapsed, toggle] = useState(false);
  const [prefs, setPrefs] = useState(initialPrefs);
  const [systemDark, setSystem] = useState(appearance.matches);
  const dark =
    prefs.theme === "dark" || (prefs.theme === "system" && systemDark);
  const [storedHistory, setHistory] = useState(() =>
    start({ page: "Sammlung", filter: initial, focus: null, scroll: 0 }),
  );
  const [version, revise] = useState(0);
  const refresh = () => revise((n) => n + 1);
  const [revision, revalidate] = useState(0);
  const refreshInPlace = () => revalidate((n) => n + 1);
  const [editing, edit] = useState(false);
  const [dirty, mark] = useState(false);
  const [pending, setPending] = useState<() => void>();
  const [busy, working] = useState("");
  const [manualImport, setManualImport] = useState(false);
  const [tutorial, setTutorial] = useState(false);
  const scroll = useRef(0);
  const [note, message] = useState<{
    text: string;
    intent: "success" | "warning" | "error";
  }>();
  const notify = (text: string, error = false) =>
    message({ text, intent: error ? "error" : "success" });
  const [update, offer] = useState<AvailableUpdate | null>(null);
  const [showUpdate, setShowUpdate] = useState(true);
  const updateBanner = useRef<HTMLDivElement>(null);
  const [updating, setUpdating] = useState(false);
  const meta = useQuery<Meta>("meta", {}, version, 0, revision);
  const m = meta.data;
  const routes = useMemo(
    () => (m ? syncCustomFields(storedHistory, m.customFields) : storedHistory),
    [storedHistory, m],
  );
  const { page, filter, focus, id, anchor } = routes.current;
  const setup = m?.count === 0 && m.onboarding;
  const results = useResults(
    filter,
    version,
    !!m && !setup && (page === "Sammlung" || page === "Fotos"),
    revision,
  );
  const ids = results.data;
  const history = useMemo(() => syncSelection(routes, ids), [routes, ids]);
  // Entfernte Filter und Markierungen dürfen bei der nächsten Suche nicht wiederkehren.
  if (history !== storedHistory) setHistory(history);
  const countries = useMemo(() => countryTotals(m?.places ?? []), [m]);
  const [proposals, setProposals] = useState<string[]>([]);
  const suggesting = m?.mcp.access === "suggest";
  useEffect(() => {
    // ponytail: Der Assistent läuft in einem eigenen Prozess, deshalb alle drei Sekunden
    // nachsehen. Ein Dateiwächter lohnt sich erst, wenn das auffällt.
    let timer: ReturnType<typeof setTimeout>;
    let live = true;
    async function look() {
      const names = await request<string[]>("proposalNames").catch(() => null);
      if (!live) return;
      if (names)
        setProposals((old) => (old.join() === names.join() ? old : names));
      if (suggesting) timer = setTimeout(look, 3000);
    }
    void look();
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [suggesting, revision, version]);
  const detail = useQuery<Detail>(
    "detail",
    id ? { id } : null,
    version,
    0,
    revision,
  );
  useEffect(() => {
    localStorage.setItem("prefs", JSON.stringify(prefs));
    document.documentElement.style.colorScheme = dark ? "dark" : "light";
  }, [prefs, dark]);
  useEffect(() => {
    function color() {
      setSystem(appearance.matches);
    }
    function resize(e: KeyboardEvent) {
      if ((e.ctrlKey || e.metaKey) && ["+", "=", "-", "0"].includes(e.key)) {
        e.preventDefault();
        setPrefs((p) => ({
          ...p,
          size:
            e.key === "0"
              ? 1
              : Math.max(0, Math.min(2, p.size + (e.key === "-" ? -1 : 1))),
        }));
      }
    }
    appearance.addEventListener("change", color);
    window.addEventListener("keydown", resize);
    return () => {
      appearance.removeEventListener("change", color);
      window.removeEventListener("keydown", resize);
    };
  }, []);
  useEffect(() => {
    void migrateDesigns().catch((reason) =>
      message({
        intent: "warning",
        text:
          t(
            "Etikettendesigns konnten nicht übernommen werden. ",
            "Could not migrate label designs. ",
          ) + String(reason),
      }),
    );
    // ponytail: nur beim Start nachsehen. Ohne Netz bleibt es still.
    if (isTauri())
      void invoke<AvailableUpdate | null>("check_update").then(
        offer,
        () => null,
      );
  }, []);
  useEffect(() => {
    if (!dirty || !isTauri()) return;
    const win = getCurrentWindow();
    const listener = win.onCloseRequested((e) => {
      e.preventDefault();
      setPending(() => () => void win.destroy());
    });
    return () => {
      void listener.then((unlisten) => unlisten());
    };
  }, [dirty]);
  function guard(action: () => void) {
    if (dirty) setPending(() => action);
    else action();
  }
  function installUpdate() {
    guard(() => {
      setUpdating(true);
      // Kehrt der Aufruf zurück, gab es doch nichts mehr. Sonst startet die App neu.
      invoke("install_update")
        .then(
          () => offer(null),
          (e) => notify(localizeError(String(e)), true),
        )
        .finally(() => setUpdating(false));
    });
  }
  function snapshot(): History {
    return {
      ...history,
      current: {
        ...history.current,
        scroll: scroll.current,
        anchor: undefined,
      },
    };
  }
  function display(next: History) {
    scroll.current = next.current.scroll;
    setHistory(next);
    edit(false);
    message(undefined);
  }
  function changePrefs(next: Prefs) {
    if (next.language !== prefs.language) {
      setLanguage(next.language);
      message(undefined);
    }
    setPrefs(next);
    setHistory((h) => filterHistory(h, next));
    if (!next.labelsEnabled) keepOrder(undefined);
  }
  function change(next: Filter) {
    setHistory({
      ...history,
      current: {
        ...history.current,
        filter: next,
        // Beim Umsortieren und beim Wechsel zu den Etiketten bleiben die Häkchen erhalten.
        selection:
          next.q === filter.q && next.rules === filter.rules
            ? history.current.selection
            : undefined,
        scroll: 0,
        anchor: undefined,
      },
      future: [],
    });
  }
  function go(direction: -1 | 1) {
    if (editing && direction === -1) {
      guard(() => edit(false));
      return;
    }
    const current = snapshot();
    const next = travel(current, direction);
    if (next !== current) guard(() => display(next));
  }
  function navigate(to: Page, focusId: number | null = null, print = false) {
    if (busy || !pageEnabled(to, prefs)) return;
    if (
      to === "Sammlung" &&
      page === "Etiketten" &&
      history.past.at(-1)?.page === "Sammlung" &&
      !history.past.at(-1)?.id
    ) {
      go(-1);
      return;
    }
    if (to === page && focusId === null) {
      if (id) guard(() => display(travel(snapshot(), -1)));
      else if (editing) guard(() => edit(false));
      return;
    }
    guard(() =>
      display(
        visit(snapshot(), {
          page: to,
          print: to === "Etiketten" && print,
          focus: focusId,
          scroll: 0,
          filter: {
            ...initial,
            photos: to === "Fotos",
          },
        }),
      ),
    );
  }
  async function addLabels(entries: number[]) {
    if (!prefs.labelsEnabled || busy) return;
    if (!entries.length) {
      navigate("Etiketten", null, true);
      return;
    }
    working(t("Etikettenliste wird ergänzt …", "Adding to the label list …"));
    try {
      const added = await request<number>("changeLabelQueue", {
        ids: entries,
        remove: false,
      });
      navigate("Etiketten", entries[0], true);
      notify(
        added
          ? t(
              number(added) +
                (added === 1 ? " Stufe hinzugefügt." : " Stufen hinzugefügt."),
              number(added) +
                (added === 1 ? " specimen added." : " specimens added."),
            )
          : t("Bereits in der Etikettenliste.", "Already in the label list."),
      );
    } catch (reason) {
      notify(String(reason), true);
    } finally {
      working("");
    }
  }
  function open(idToOpen: number) {
    const current = snapshot();
    display(visit(current, { ...current.current, id: idToOpen }));
  }
  async function moveToTrash() {
    if (!id) return;
    working(
      t(
        "Stufe wird in den Papierkorb verschoben …",
        "Moving specimen to trash…",
      ),
    );
    try {
      await request("moveToTrash", { id });
      display(afterDelete(history, id));
      refresh();
      notify(
        t(
          "Stufe in den Papierkorb verschoben. Dort kannst du sie drei Monate lang wiederherstellen.",
          "Specimen moved to trash. You can restore it within three months.",
        ),
      );
    } catch (e) {
      notify(localizeError(String(e)), true);
    } finally {
      working("");
    }
  }
  function related(target: Place | string, countryQuery?: string) {
    const current = snapshot();
    if (page === "Fundstellenkarte") {
      current.current.countryQuery = countryQuery;
      if (countryQuery !== undefined) current.current.focus = null;
    }
    display(
      visit(current, {
        page: "Sammlung",
        focus: null,
        scroll: 0,
        filter: { ...initial, rules: [locationRule(target)] },
      }),
    );
  }
  async function indexPhotos() {
    working(t("Fotos werden zugeordnet …", "Matching photos…"));
    try {
      const n = await request<Record<string, number>>("indexPhotos");
      refresh();
      notify(
        t(
          `${number(n.link + n.code + n.words)} Fotos zugeordnet: ${number(n.link)} über den alten Fotoverweis, ${number(n.code)} über die Nummer, ${number(n.words)} über den Wortvergleich. ` +
            `${number(n.added)} Verknüpfungen neu, ${number(n.removed)} entfernt, ${number(n.kept)} Fotos waren schon verknüpft. ` +
            `${number(n.ambiguous + n.unknown)} Fotos ohne Zuordnung, ${number(n.skipped)} Dateien in anderem Format übersprungen.`,
          `Photos matched: ${number(n.link + n.code + n.words)}. By original reference: ${number(n.link)}, by number: ${number(n.code)}, by name: ${number(n.words)}. ` +
            `Links added: ${number(n.added)}, removed: ${number(n.removed)}, unchanged: ${number(n.kept)}. ` +
            `Unmatched photos: ${number(n.ambiguous + n.unknown)}. Unsupported files skipped: ${number(n.skipped)}.`,
        ),
      );
    } catch (e) {
      notify(localizeError(String(e)), true);
    } finally {
      working("");
    }
  }
  function startImport() {
    message(undefined);
    setManualImport(true);
  }
  const standalone = setup || (!m && version === 0);
  const d = id ? detail.data : undefined;
  const place = d ? m?.places.find((p) => p.id === d.placeId) : undefined;
  const error = meta.error || (id ? detail.error : undefined);
  const position = id && ids ? ids.indexOf(id) : -1;
  function step(direction: -1 | 1) {
    const next = ids?.[position + direction];
    if (position < 0 || !next) return;
    // Blättern ersetzt die aktuelle Detailansicht. Zurück führt direkt zur Liste.
    display({
      ...history,
      current: { ...history.current, id: next },
      future: [],
    });
  }
  const shortcuts = useEffectEvent((event: MouseEvent | KeyboardEvent) => {
    if (
      event.defaultPrevented ||
      busy ||
      standalone ||
      tutorial ||
      pending ||
      updating ||
      document.querySelector("dialog[open]")
    )
      return;
    if (event instanceof MouseEvent) {
      const direction = mouseDirection(event.button);
      if (!direction) return;
      event.preventDefault();
      if (event.type === "mouseup") go(direction);
      return;
    }
    if (event.ctrlKey || event.metaKey || event.shiftKey || event.isComposing)
      return;
    if (
      event.key === "BrowserBack" ||
      (event.altKey && event.key === "ArrowLeft")
    ) {
      event.preventDefault();
      go(-1);
    } else if (
      event.key === "BrowserForward" ||
      (event.altKey && event.key === "ArrowRight")
    ) {
      event.preventDefault();
      go(1);
    } else if (d && !editing && !event.altKey && position >= 0) {
      if (
        event.target instanceof Element &&
        event.target.closest(
          'input, textarea, select, [contenteditable], [role="menu"], [role="dialog"], [role="listbox"]',
        )
      )
        return;
      const direction = resultDirection(event.key);
      if (!direction) return;
      event.preventDefault();
      step(direction);
    }
  });
  useEffect(() => {
    const handle = (event: MouseEvent | KeyboardEvent) => shortcuts(event);
    window.addEventListener("keydown", handle);
    window.addEventListener("mousedown", handle);
    window.addEventListener("mouseup", handle);
    window.addEventListener("auxclick", handle);
    return () => {
      window.removeEventListener("keydown", handle);
      window.removeEventListener("mousedown", handle);
      window.removeEventListener("mouseup", handle);
      window.removeEventListener("auxclick", handle);
    };
  }, []);
  const [cleanup, setCleanup] = useState(0);
  useEffect(() => {
    // Auch nach längerem Betrieb aufräumen. Offene Formulare bleiben dabei erhalten.
    const timer = setInterval(
      () => {
        request<number>("purgeExpired")
          .then((count) => {
            if (count) setCleanup((v) => v + 1);
          })
          .catch((e) => message({ text: String(e), intent: "error" }));
      },
      60 * 60 * 1000,
    );
    return () => clearInterval(timer);
  }, []);
  function render() {
    if (error)
      return (
        <div className="empty" role="alert">
          {error}
          <Button onClick={refresh}>
            {t("Erneut versuchen", "Try again")}
          </Button>
        </div>
      );
    if (busy || !m || (id && !d))
      return (
        <Spinner
          label={busy || t("Sammlung wird geladen …", "Loading collection…")}
        />
      );
    if (setup)
      return (
        <Welcome
          language={prefs.language}
          startImport={startImport}
          changeLanguage={(language) => changePrefs({ ...prefs, language })}
          finish={(action) => {
            if (action === "add") edit(true);
            if (action === "tour") setTutorial(true);
            if (action === "restore")
              notify(t("Sammlung wiederhergestellt.", "Collection restored."));
            refresh();
          }}
        />
      );
    if (editing)
      return (
        <Editor
          data={d}
          meta={m}
          labelsEnabled={prefs.labelsEnabled}
          dirty={() => mark(true)}
          back={() => guard(() => edit(false))}
          saved={(newId, queued) => {
            mark(false);
            if (d) edit(false);
            else {
              const list = {
                ...history.current,
                filter: initial,
                scroll: 0,
                anchor: undefined,
              };
              display(
                visit({ ...history, current: list }, { ...list, id: newId }),
              );
            }
            refresh();
            notify(
              queued
                ? t(
                    "Stufe gespeichert und zur Etikettenliste hinzugefügt.",
                    "Specimen saved and added to the label list.",
                  )
                : t("Stufe gespeichert.", "Specimen saved."),
            );
          }}
        />
      );
    if (d)
      return (
        <Specimen
          key={d.id}
          data={d}
          meta={m}
          search={filter}
          parent={pageTitle(page)}
          place={place}
          prefs={prefs}
          setFactFields={(factFields) =>
            setPrefs((p) => ({ ...p, factFields }))
          }
          back={() => go(-1)}
          position={position}
          total={ids?.length ?? 0}
          step={step}
          moveToTrash={moveToTrash}
          labels={() => addLabels([d.id])}
          edit={() => {
            message(undefined);
            edit(true);
          }}
          map={() => navigate("Fundstellenkarte", place?.id)}
          countryTotal={countries.get(d.country)}
          related={related}
          notify={notify}
          refresh={refreshInPlace}
        />
      );
    if (page === "Etiketten")
      return (
        <Suspense
          fallback={
            <Spinner
              label={t("Etiketten werden geladen …", "Loading labels…")}
            />
          }
        >
          <LabelStudio
            mineralEdits={m.mineralEdits}
            customFields={m.customFields}
            order={order}
            keep={keepOrder}
            print={!!history.current.print}
            initialId={anchor ?? focus}
            openSpecimen={open}
            collection={() => navigate("Sammlung")}
            mark={mark}
            guard={guard}
          />
        </Suspense>
      );
    if (page === "Papierkorb")
      return <Trash refresh={refresh} notify={notify} version={cleanup} />;
    if (page === "KI-Vorschläge")
      return (
        <Suspense fallback={<Spinner />}>
          <Proposals
            meta={m}
            showSystem={
              prefs.mineralFacts && prefs.factFields.includes("system")
            }
            settings={() =>
              display(
                visit(snapshot(), {
                  page: "Einstellungen",
                  filter: initial,
                  focus: null,
                  scroll: 0,
                  settings: { tab: "Experimente", query: "", focusMcp: true },
                }),
              )
            }
            view={history.current.review}
            setView={(review) =>
              setHistory((h) => ({
                ...h,
                current: { ...h.current, review },
              }))
            }
            revision={revision + proposals.join()}
            open={open}
            related={related}
            refresh={refreshInPlace}
            notify={notify}
          />
        </Suspense>
      );
    if (page === "Einstellungen")
      return (
        <Settings
          prefs={prefs}
          meta={m}
          setPrefs={changePrefs}
          view={history.current.settings}
          setView={(settings) =>
            setHistory((h) => ({
              ...h,
              current: { ...h.current, settings },
            }))
          }
          refresh={(restored) => {
            if (restored) {
              keepOrder(undefined);
              display(start(history.current));
              refresh();
            } else refreshInPlace();
          }}
          notify={notify}
          startImport={startImport}
          startTutorial={() => {
            navigate("Sammlung");
            setTutorial(true);
          }}
          indexPhotos={indexPhotos}
        />
      );
    if (page === "Fundstellenkarte")
      return (
        <Suspense
          fallback={
            <Spinner label={t("Karte wird geladen …", "Loading map…")} />
          }
        >
          <MapPage
            meta={m}
            atlas={prefs.atlas}
            locationSuggestions={prefs.locationSuggestions}
            mark={mark}
            guard={guard}
            focus={focus}
            countries={countries}
            countryQuery={history.current.countryQuery}
            dark={dark}
            refresh={refreshInPlace}
            notify={notify}
            related={related}
          />
        </Suspense>
      );
    return (
      <>
        <Collection
          key={page}
          filter={filter}
          meta={m}
          change={change}
          refresh={refresh}
          refreshInPlace={refreshInPlace}
          results={results}
          features={prefs}
          selection={history.current.selection}
          setSelection={(selection) =>
            setHistory((h) => ({
              ...h,
              current: { ...h.current, selection },
            }))
          }
          labels={() =>
            addLabels(
              labelJob(ids ?? [], m.count, history.current.selection).ids,
            )
          }
          anchor={anchor}
          open={open}
          add={() => edit(true)}
          scrollRef={scroll}
          notify={notify}
          collection={() => navigate("Sammlung")}
          startTutorial={() => setTutorial(true)}
          showTrash={() => navigate("Papierkorb")}
          size={prefs.size}
        />
        {tutorial && page === "Sammlung" && (
          <Tutorial
            meta={m}
            prefs={prefs}
            close={() => setTutorial(false)}
            add={() => {
              setTutorial(false);
              edit(true);
            }}
          />
        )}
      </>
    );
  }
  function pageButton(name: Page, Regular: FluentIcon, Filled: FluentIcon) {
    const label = pageTitle(name);
    const waiting = name === "KI-Vorschläge" ? proposals.length : 0;
    return (
      <button
        key={name}
        data-tutorial={name}
        title={label}
        aria-label={waiting ? `${label} (${number(waiting)})` : label}
        aria-current={page === name ? "page" : undefined}
        className="plain nav"
        onClick={() => navigate(name)}
      >
        {page === name ? <Filled /> : <Regular />}
        <span>{label}</span>
        <CounterBadge count={waiting} size="small" />
      </button>
    );
  }
  const feedbackHint = t(
    "Öffnet GitHub im Browser",
    "Opens GitHub in your browser",
  );
  function feedbackButton(
    kind: "bug" | "feature",
    label: string,
    Icon: FluentIcon,
  ) {
    return (
      <button
        className="plain nav"
        title={label + " · " + feedbackHint}
        aria-label={label}
        aria-describedby="feedback-hint"
        onClick={() =>
          request("openFeedback", { kind }).catch((e) =>
            notify(String(e), true),
          )
        }
      >
        <Icon />
        <span>
          {label}
          <Open16Regular aria-hidden="true" />
        </span>
      </button>
    );
  }
  const theme = {
    ...(dark ? webDarkTheme : webLightTheme),
    fontFamilyBase: '"Segoe UI Variable Text","Segoe UI",system-ui,sans-serif',
    fontFamilyMonospace: "Consolas,ui-monospace,monospace",
    fontSizeBase300: ["13px", "14px", "17px"][prefs.size],
    lineHeightBase300: ["18px", "20px", "23px"][prefs.size],
  };
  return (
    <FluentProvider
      theme={theme}
      className={
        "app size" +
        prefs.size +
        (dark ? " dark" : "") +
        (collapsed ? " collapsed" : "")
      }
    >
      <TitleBar notify={notify} />
      {!standalone && (
        <nav aria-label={t("Hauptnavigation", "Main navigation")}>
          <button
            className="plain hamburger"
            aria-label={t("Navigation umschalten", "Toggle navigation")}
            onClick={() => toggle(!collapsed)}
          >
            <Navigation20Regular />
          </button>
          {pages
            .filter(
              ([name]) =>
                pageEnabled(name, prefs) &&
                (name !== "KI-Vorschläge" ||
                  suggesting ||
                  proposals.length > 0 ||
                  page === name),
            )
            .map((item) => pageButton(...item))}
          <div className="feedbackLinks">
            <span id="feedback-hint" hidden>
              {feedbackHint}
            </span>
            {feedbackButton(
              "bug",
              t("Fehler melden", "Report a bug"),
              Bug20Regular,
            )}
            {feedbackButton(
              "feature",
              t("Funktionswunsch", "Request a feature"),
              Lightbulb20Regular,
            )}
          </div>
          {update && (
            <UpdateButton
              update={update}
              showBanner={() => {
                setShowUpdate(true);
                requestAnimationFrame(() => updateBanner.current?.focus());
              }}
            />
          )}
          {pageButton("Einstellungen", Settings20Regular, Settings20Filled)}
        </nav>
      )}
      <main className={standalone ? "standalone" : undefined}>
        {!standalone && update && showUpdate && (
          <MessageBar
            ref={updateBanner}
            tabIndex={-1}
            className="updateBanner"
            intent="info"
            layout="singleline"
            icon={<ArrowCircleDown20Regular />}
          >
            <MessageBarBody>
              <MessageBarTitle>
                {t(
                  `Version ${update.version} ist verfügbar.`,
                  `Version ${update.version} is available.`,
                )}
              </MessageBarTitle>{" "}
              {t(
                "Beim Aktualisieren startet die App neu.",
                "The app will restart to install it.",
              )}
            </MessageBarBody>
            <MessageBarActions
              containerAction={
                <Button
                  appearance="transparent"
                  size="medium"
                  icon={<Dismiss16Regular />}
                  aria-label={t("Später aktualisieren", "Update later")}
                  disabled={updating}
                  onClick={() => setShowUpdate(false)}
                />
              }
            >
              <Button
                appearance="primary"
                size="medium"
                disabled={updating}
                onClick={installUpdate}
              >
                {updating
                  ? t("Lädt …", "Downloading…")
                  : t("Jetzt aktualisieren", "Update now")}
              </Button>
            </MessageBarActions>
          </MessageBar>
        )}
        {note && (
          <MessageBar intent={note.intent}>
            <MessageBarBody>{note.text}</MessageBarBody>
            <MessageBarActions
              containerAction={
                <Button
                  appearance="transparent"
                  icon={<Dismiss16Regular />}
                  aria-label={t("Hinweis schließen", "Dismiss notification")}
                  onClick={() => message(undefined)}
                />
              }
            />
          </MessageBar>
        )}
        {render()}
        {manualImport && m && (
          <ImportWizard
            savedFolder={m.folder}
            finish={(summary, warning) => {
              setManualImport(false);
              if (summary) {
                keepOrder(undefined);
                display(
                  start({
                    page: "Sammlung",
                    filter: initial,
                    focus: null,
                    scroll: 0,
                  }),
                );
                message({
                  text: summary,
                  intent: warning ? "warning" : "success",
                });
                refresh();
              }
            }}
          />
        )}
      </main>
      {pending && (
        <Confirm
          title={
            page === "Fundstellenkarte"
              ? t("Auswahl verwerfen?", "Discard selection?")
              : t("Änderungen verwerfen?", "Discard changes?")
          }
          text={
            page === "Fundstellenkarte"
              ? t(
                  "Die ausgewählten Positionen wurden noch nicht gespeichert.",
                  "The selected positions have not been saved.",
                )
              : t(
                  "Deine Eingaben wurden noch nicht gespeichert.",
                  "Your changes have not been saved.",
                )
          }
          action={t("Verwerfen", "Discard")}
          cancel={() => setPending(undefined)}
          accept={() => {
            mark(false);
            setPending(undefined);
            pending();
          }}
        />
      )}
    </FluentProvider>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
