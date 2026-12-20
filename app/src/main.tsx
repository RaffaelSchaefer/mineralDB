import { lazy, Suspense, useEffect, useRef, useState } from "react";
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
} from "@fluentui/react-components";
import {
  Navigation20Regular,
  Library20Regular,
  Library20Filled,
  ImageMultiple20Regular,
  ImageMultiple20Filled,
  Map20Regular,
  Map20Filled,
  Settings20Regular,
  Settings20Filled,
  Subtract16Regular,
  Square12Regular,
  Dismiss16Regular,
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
  type Notice,
  type Page,
  type Prefs,
  type Filter,
  type Place,
} from "./api";
import Collection from "./Collection";
import { Specimen, Editor } from "./Specimen";
import { Confirm } from "./shared";
import Settings from "./Settings";
import Onboarding from "./Onboarding";
import Tutorial from "./Tutorial";
import "./style.css";

const MapPage = lazy(() => import("./MapPage"));
const pages = [
  ["Sammlung", Library20Regular, Library20Filled],
  ["Fotos", ImageMultiple20Regular, ImageMultiple20Filled],
  ["Fundstellenkarte", Map20Regular, Map20Filled],
  ["Einstellungen", Settings20Regular, Settings20Filled],
] as const;
const appearance = window.matchMedia("(prefers-color-scheme: dark)");
const defaultPrefs: Prefs = { theme: "light", size: 1, convert: true };
function getPrefs(): Prefs {
  try {
    return {
      ...defaultPrefs,
      ...JSON.parse(localStorage.getItem("prefs") ?? "{}"),
    };
  } catch {
    return defaultPrefs;
  }
}
function TitleBar({ notify }: { notify: Notice }) {
  const reportError = (error: unknown) => notify(String(error), true);
  function toggleMaximize() {
    getCurrentWindow().toggleMaximize().catch(reportError);
  }
  return (
    <header
      data-tauri-drag-region
      onDoubleClick={(e) => {
        if (e.target === e.currentTarget) toggleMaximize();
      }}
    >
      {document.title}
      <button
        className="plain"
        aria-label="Minimieren"
        onClick={() => getCurrentWindow().minimize().catch(reportError)}
      >
        <Subtract16Regular />
      </button>
      <button
        className="plain"
        aria-label="Maximieren oder wiederherstellen"
        onClick={toggleMaximize}
      >
        <Square12Regular />
      </button>
      <button
        className="plain close"
        aria-label="Schließen"
        onClick={() => getCurrentWindow().close().catch(reportError)}
      >
        <Dismiss16Regular />
      </button>
    </header>
  );
}
function App() {
  const [collapsed, toggle] = useState(false);
  const [prefs, setPrefs] = useState(getPrefs);
  const [systemDark, setSystem] = useState(appearance.matches);
  const dark =
    prefs.theme === "dark" || (prefs.theme === "system" && systemDark);
  const [page, setPage] = useState<Page>("Sammlung");
  const [version, revise] = useState(0);
  const refresh = () => revise((n) => n + 1);
  const [id, show] = useState<number>();
  const [editing, edit] = useState(false);
  const [dirty, mark] = useState(false);
  const [pending, setPending] = useState<() => void>();
  const [focus, locate] = useState<number | null>(null);
  const [filter, change] = useState<Filter>(initial);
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
  const [update, offer] = useState<string | null>(null);
  const [updating, setUpdating] = useState(false);
  const meta = useQuery<Meta>("meta", {}, version);
  const detail = useQuery<Detail>("detail", id ? { id } : null, version);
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
    // ponytail: nur beim Start nachsehen. Ohne Netz bleibt es still.
    if (isTauri())
      void invoke<string | null>("check_update").then(offer, () => null);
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
          (e) => notify(String(e), true),
        )
        .finally(() => setUpdating(false));
    });
  }
  function navigate(to: Page, site?: Place) {
    guard(() => {
      if (to !== page || site) {
        change({
          ...initial,
          photos: to === "Fotos",
          rules:
            to === "Sammlung" && site
              ? [{ field: "place", value: String(site.id), exclude: false }]
              : [],
        });
        scroll.current = 0;
      }
      show(undefined);
      edit(false);
      setPage(to);
      locate(site?.id ?? null);
      message(undefined);
    });
  }
  function related(site: Place) {
    navigate("Sammlung", site);
  }
  async function indexPhotos() {
    working("Fotos werden zugeordnet …");
    try {
      const n = await request<Record<string, number>>("indexPhotos");
      refresh();
      notify(
        `${number(n.link + n.code + n.words)} Fotos zugeordnet: ${number(n.link)} über den alten Fotoverweis, ${number(n.code)} über die Nummer, ${number(n.words)} über den Wortvergleich. ` +
          `${number(n.added)} Verknüpfungen neu, ${number(n.removed)} entfernt, ${number(n.kept)} Fotos waren schon verknüpft. ` +
          `${number(n.ambiguous + n.unknown)} Fotos ohne Zuordnung, ${number(n.skipped)} Dateien in anderem Format übersprungen.`,
      );
    } catch (e) {
      notify(String(e), true);
    } finally {
      working("");
    }
  }
  function startImport() {
    message(undefined);
    setManualImport(true);
  }
  const m = meta.data;
  const setup = m?.count === 0 && (m.onboarding || manualImport);
  const standalone = setup || (!m && version === 0);
  const d = id ? detail.data : undefined;
  const place = d ? m?.places.find((p) => p.id === d.placeId) : undefined;
  const error = meta.error || (id ? detail.error : undefined);
  function render() {
    if (error)
      return (
        <div className="empty" role="alert">
          {error}
          <Button onClick={refresh}>Erneut versuchen</Button>
        </div>
      );
    if (busy || !m || (id && !d))
      return <Spinner label={busy || "Sammlung wird geladen …"} />;
    if (setup)
      return (
        <Onboarding
          firstRun={m.onboarding}
          savedFolder={m.folder}
          finish={(summary, warning) => {
            setManualImport(false);
            if (m.onboarding) setTutorial(true);
            if (summary) {
              navigate("Sammlung");
              change(initial);
              scroll.current = 0;
              message({
                text: summary,
                intent: warning ? "warning" : "success",
              });
            }
            if (summary || m.onboarding) refresh();
          }}
        />
      );
    if (editing)
      return (
        <Editor
          data={d}
          meta={m}
          dirty={() => mark(true)}
          back={() => guard(() => edit(false))}
          saved={(newId) => {
            mark(false);
            show(newId);
            edit(false);
            refresh();
            notify("Stufe gespeichert.");
            if (!d) {
              change(initial);
              scroll.current = 0;
            }
          }}
        />
      );
    if (d)
      return (
        <Specimen
          data={d}
          search={filter}
          parent={page}
          place={place}
          convert={prefs.convert}
          back={() => {
            show(undefined);
            message(undefined);
          }}
          edit={() => {
            message(undefined);
            edit(true);
          }}
          map={() => navigate("Fundstellenkarte", place)}
          related={() => place && related(place)}
          notify={notify}
          refresh={refresh}
        />
      );
    if (page === "Einstellungen")
      return (
        <Settings
          prefs={prefs}
          meta={m}
          setPrefs={setPrefs}
          refresh={refresh}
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
        <Suspense fallback={<Spinner label="Karte wird geladen …" />}>
          <MapPage
            meta={m}
            focus={focus}
            dark={dark}
            refresh={refresh}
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
          open={show}
          add={() => edit(true)}
          scrollRef={scroll}
          notify={notify}
          collection={() => navigate("Sammlung")}
          startImport={startImport}
          size={prefs.size}
        />
        {tutorial && page === "Sammlung" && (
          <Tutorial meta={m} close={() => setTutorial(false)} />
        )}
      </>
    );
  }
  const theme = {
    ...(dark ? webDarkTheme : webLightTheme),
    fontFamilyBase: '"Segoe UI Variable Text","Segoe UI",system-ui,sans-serif',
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
        <nav aria-label="Hauptnavigation">
          <button
            className="plain hamburger"
            aria-label="Navigation umschalten"
            onClick={() => toggle(!collapsed)}
          >
            <Navigation20Regular />
          </button>
          {pages.map(([name, Regular, Filled]) => (
            <button
              key={name}
              data-tutorial={name}
              title={name}
              aria-label={name}
              aria-current={page === name ? "page" : undefined}
              className="plain nav"
              onClick={() => navigate(name)}
            >
              {page === name ? <Filled /> : <Regular />}
              <span>{name}</span>
            </button>
          ))}
        </nav>
      )}
      <main className={standalone ? "standalone" : undefined}>
        {!standalone && update && (
          <MessageBar intent="info">
            <MessageBarBody>
              Version {update} ist verfügbar. Beim Aktualisieren startet die App
              neu.
            </MessageBarBody>
            <MessageBarActions
              containerAction={
                <Button
                  appearance="transparent"
                  icon={<Dismiss16Regular />}
                  aria-label="Später aktualisieren"
                  disabled={updating}
                  onClick={() => offer(null)}
                />
              }
            >
              <Button disabled={updating} onClick={installUpdate}>
                {updating ? "Lädt …" : "Jetzt aktualisieren"}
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
                  aria-label="Hinweis schließen"
                  onClick={() => message(undefined)}
                />
              }
            />
          </MessageBar>
        )}
        {render()}
      </main>
      {pending && (
        <Confirm
          title="Änderungen verwerfen?"
          text="Deine Eingaben wurden noch nicht gespeichert."
          action="Verwerfen"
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
