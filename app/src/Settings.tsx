import { useEffect, useRef, useState } from "react";
import {
  Button,
  SearchBox,
  Spinner,
  Switch,
  Tab,
  TabList,
} from "@fluentui/react-components";
import {
  ArrowLeft20Regular,
  ArrowExportLtr20Regular,
  ArrowImport20Regular,
  ArrowSync20Regular,
  BookOpen20Regular,
  Database20Regular,
  FolderOpen20Regular,
  History20Regular,
  ImageMultiple20Regular,
  Map20Regular,
  Options20Regular,
  Save20Regular,
  SearchRegular,
  Settings20Regular,
  Tag20Regular,
} from "@fluentui/react-icons";
import { type Meta, type Prefs, type Notice, number, request } from "./api";
import { Confirm, exportXlsx } from "./shared";
import { highlight } from "./Highlight";
import { matchTerms } from "./matches";
import FactFieldPicker from "./FactFieldPicker";
import {
  settingsGroups,
  settingsTabs,
  sizes,
  themes,
  type Setting,
  type SettingsTab,
  type SettingsView,
} from "./settingsSearch";
import licenses from "../THIRD-PARTY-NOTICES.txt?raw";
import "./settings.css";

const tabIcons = {
  Allgemein: Settings20Regular,
  Funktionen: Options20Regular,
  Fotos: ImageMultiple20Regular,
  "Daten & Sicherung": Database20Regular,
};

const featureIcons: Partial<Record<Setting["id"], typeof Map20Regular>> = {
  galleryEnabled: ImageMultiple20Regular,
  mapEnabled: Map20Regular,
  labelsEnabled: Tag20Regular,
  excelEnabled: ArrowExportLtr20Regular,
};

const modifier = /Mac/.test(navigator.platform) ? "⌘" : "Strg";

type Props = {
  view?: SettingsView;
  setView: (view: SettingsView) => void;
  meta: Meta;
  prefs: Prefs;
  setPrefs: (p: Prefs) => void;
  notify: Notice;
  refresh: (restored: boolean) => void;
  startImport: () => void;
  startTutorial: () => void;
  indexPhotos: () => void;
};
export default function Settings({
  view = { tab: "Allgemein", query: "" },
  setView,
  meta,
  prefs,
  setPrefs,
  notify,
  refresh,
  startImport,
  startTutorial,
  indexPhotos,
}: Props) {
  const [confirm, set] = useState(false);
  const [pending, setPending] = useState<string>();
  const busy = !!pending;
  async function showHidden(show: boolean) {
    setPending("showHidden");
    try {
      await request("showHidden", { show });
      refresh(false);
    } catch (e) {
      notify(String(e), true);
    } finally {
      setPending(undefined);
    }
  }
  async function run(
    action: "backup" | "restore" | "export" | "chooseFolder" | "saveUnassigned",
  ) {
    set(false);
    setPending(action);
    try {
      if (action === "export") {
        await exportXlsx(
          await request<number[]>("find", { filter: {} }),
          notify,
        );
        return;
      }
      const path = await request<string | null>(action);
      if (!path) return;
      if (action === "restore" || action === "chooseFolder")
        refresh(action === "restore");
      if (action !== "chooseFolder")
        notify(
          {
            backup: "Sicherung gespeichert in ",
            restore: "Wiederhergestellt. Vorherige Sammlung gesichert in ",
            saveUnassigned: "Excel-Liste gespeichert in ",
          }[action] + path,
        );
    } catch (e) {
      notify(String(e), true);
    } finally {
      setPending(undefined);
    }
  }
  const { query, tab } = view;
  const searching = !!query.trim();
  const ranges = matchTerms(query.trim().split(/\s+/));
  const mark = (text: string) => highlight(text, ranges(text));
  const search = useRef<HTMLInputElement>(null);
  const groups = settingsGroups(query, tab, {
    count: meta.count,
    unassigned: meta.unassigned,
    mapEnabled: prefs.mapEnabled,
  });
  const resultCount = groups.reduce((n, group) => n + group.rows.length, 0);

  useEffect(() => {
    function focusSearch(e: KeyboardEvent) {
      if (
        (e.ctrlKey || e.metaKey) &&
        e.key.toLowerCase() === "f" &&
        !e.altKey &&
        !e.shiftKey &&
        !e.isComposing &&
        !e.defaultPrevented &&
        !document.querySelector("dialog[open]")
      ) {
        e.preventDefault();
        search.current?.focus();
        search.current?.select();
      }
    }
    window.addEventListener("keydown", focusSearch);
    return () => window.removeEventListener("keydown", focusSearch);
  }, []);

  function clearSearch() {
    setView({ tab, query: "" });
    search.current?.focus();
  }

  function control({ id, title }: Setting) {
    switch (id) {
      case "theme":
        return (
          <div
            className="themeOptions"
            role="radiogroup"
            aria-label={title}
            aria-describedby="hint-theme"
          >
            {Object.entries(themes).map(([theme, label]) => (
              <label key={theme}>
                <span
                  className={"schemePreview scheme-" + theme}
                  aria-hidden="true"
                >
                  <span className="schemeWindow" />
                </span>
                <input
                  type="radio"
                  name="theme"
                  value={theme}
                  checked={prefs.theme === theme}
                  onChange={() =>
                    setPrefs({ ...prefs, theme: theme as Prefs["theme"] })
                  }
                />
                {label}
              </label>
            ))}
          </div>
        );
      case "size":
        return (
          <div
            className="fontSizeOptions"
            role="radiogroup"
            aria-label={title}
            aria-describedby="hint-size"
          >
            {sizes.map((size, index) => (
              <label key={size}>
                <input
                  type="radio"
                  name="size"
                  value={index}
                  checked={prefs.size === index}
                  onChange={() => setPrefs({ ...prefs, size: index })}
                />
                <span>{size}</span>
              </label>
            ))}
          </div>
        );
      case "tutorial":
        return (
          <Button icon={<BookOpen20Regular />} onClick={startTutorial}>
            Tutorial starten
          </Button>
        );
      case "chooseFolder":
        return (
          <Button
            icon={<FolderOpen20Regular />}
            disabled={busy}
            onClick={() => run(id)}
          >
            Ordner wählen
          </Button>
        );
      case "indexPhotos":
        return (
          <Button
            icon={<ArrowSync20Regular />}
            disabled={busy || !meta.folder || !meta.count}
            onClick={indexPhotos}
          >
            Fotos zuordnen
          </Button>
        );
      case "saveUnassigned":
      case "export":
        return (
          <Button
            disabled={busy}
            icon={
              pending === id ? (
                <Spinner size="tiny" />
              ) : (
                <ArrowExportLtr20Regular />
              )
            }
            onClick={() => run(id)}
          >
            {pending === id
              ? "Excel-Datei wird erstellt …"
              : id === "export"
                ? "Als Excel exportieren"
                : "Offene Fotos exportieren"}
          </Button>
        );
      case "backup":
        return (
          <Button
            appearance="primary"
            icon={<Save20Regular />}
            disabled={busy}
            onClick={() => run(id)}
          >
            Jetzt sichern
          </Button>
        );
      case "restore":
        return (
          <Button
            icon={<History20Regular />}
            disabled={busy}
            onClick={() => set(true)}
          >
            Wiederherstellen
          </Button>
        );
      case "import":
        return (
          <Button
            disabled={busy}
            icon={<ArrowImport20Regular />}
            onClick={startImport}
          >
            ODS importieren
          </Button>
        );
      case "licenses":
        return null;
      default:
        return (
          <Switch
            id={"pref-" + id}
            aria-describedby={"hint-" + id}
            checked={id === "showHidden" ? meta.showHidden : prefs[id]}
            disabled={id === "showHidden" && busy}
            onChange={(_, d) =>
              id === "showHidden"
                ? showHidden(d.checked)
                : setPrefs({ ...prefs, [id]: d.checked })
            }
          />
        );
    }
  }

  function setting(row: Setting) {
    const { id, title, hint } = row;
    if (id === "licenses")
      return (
        <details className="settingsLicenses" key={id}>
          <summary>{mark(title)}</summary>
          <pre>{licenses}</pre>
        </details>
      );
    const Icon = featureIcons[id];
    const toggle =
      id === "showHidden" || (id !== "theme" && id !== "size" && id in prefs);
    return (
      <div className="settingRow" key={id}>
        <div className="settingInfo">
          {Icon && <Icon aria-hidden="true" />}
          <div>
            {toggle ? (
              <label htmlFor={"pref-" + id}>{mark(title)}</label>
            ) : (
              <strong>
                {mark(title)}
                {id === "saveUnassigned" &&
                  " (" + number(meta.unassigned) + ")"}
              </strong>
            )}
            {id === "chooseFolder" && (
              <p className="folderName">
                {meta.folder ?? "Noch kein Ordner gewählt."}
              </p>
            )}
            <p id={"hint-" + id}>
              {mark(
                id === "mapEnabled" && !prefs.mapEnabled
                  ? "Aktiviere die Karte, um Fundorte anzuzeigen und die Fundorterkennung zu nutzen."
                  : (hint ?? ""),
              )}
            </p>

            {id === "showHidden" && (
              <p>
                {number(meta.photos)} Stufen mit sichtbaren Fotos ·{" "}
                {number(meta.refs)} mit alten Fotoverweisen
              </p>
            )}
            {(id === "import" || id === "export") && (
              <p>
                Mineralien.sqlite · {number(meta.count)} Stufen ·{" "}
                {number(meta.places.length)} Fundorte
              </p>
            )}
          </div>
        </div>
        {id === "mineralFacts" ? (
          <div className="factControls">
            <FactFieldPicker
              fields={prefs.factFields}
              save={(factFields) => setPrefs({ ...prefs, factFields })}
            />
            {control(row)}
          </div>
        ) : (
          control(row)
        )}
      </div>
    );
  }

  return (
    <section className="settings" aria-labelledby="settings-title">
      <div className="settingsHead">
        <div className="settingsWidth">
          <div className="settingsTitle">
            <h1 id="settings-title">Einstellungen</h1>
            <SearchBox
              input={{ ref: search }}
              aria-label="Einstellungen durchsuchen"
              placeholder="Einstellungen durchsuchen"
              contentAfter={!query ? <kbd>{modifier} F</kbd> : undefined}
              dismiss={query ? { "aria-label": "Suche löschen" } : null}
              value={query}
              onChange={(_, data) => setView({ tab, query: data.value })}
              onKeyDown={(e) => {
                if (e.key === "Escape" && query && !e.nativeEvent.isComposing) {
                  e.preventDefault();
                  clearSearch();
                }
              }}
            />
          </div>
          {searching ? (
            <div className="settingsResults">
              <Button
                appearance="subtle"
                icon={<ArrowLeft20Regular />}
                onClick={clearSearch}
              >
                Zurück zu {tab}
              </Button>
              <output>{number(resultCount)} Treffer in allen Bereichen</output>
            </div>
          ) : (
            <TabList
              aria-label="Einstellungsbereiche"
              selectedValue={tab}
              onTabSelect={(_, data) =>
                setView({ tab: data.value as SettingsTab, query: "" })
              }
            >
              {settingsTabs.map((name, i) => {
                const Icon = tabIcons[name];
                return (
                  <Tab
                    key={name}
                    value={name}
                    id={"settings-tab-" + i}
                    aria-controls="settings-panel"
                    icon={<Icon />}
                  >
                    {name}
                  </Tab>
                );
              })}
            </TabList>
          )}
        </div>
      </div>
      <div
        className="settingsBody scroll"
        id="settings-panel"
        key={searching ? "query-" + query : tab}
        role={searching ? undefined : "tabpanel"}
        aria-labelledby={
          searching ? undefined : "settings-tab-" + settingsTabs.indexOf(tab)
        }
      >
        {groups.length ? (
          <div className="settingsWidth">
            {groups.map((group) => (
              <section key={group.title} className="settingsGroup">
                <h2>
                  {searching && !group.tab.includes(group.title) && (
                    <span>{group.tab} › </span>
                  )}
                  {mark(group.title)}
                </h2>
                <div className="settingRows">{group.rows.map(setting)}</div>
                {group.note && <p className="settingsNote">{group.note}</p>}
              </section>
            ))}
          </div>
        ) : (
          <div className="empty">
            <SearchRegular />
            <h2>Keine passende Einstellung gefunden</h2>
            <p>
              Probiere einen kürzeren Begriff wie „Karte“, „Fotos“ oder
              „Schrift“.
            </p>
          </div>
        )}
      </div>
      {confirm && (
        <Confirm
          title="Sammlung wiederherstellen?"
          text="Die ausgewählte Sicherung ersetzt alle aktuellen Stufen und Fotopfade. Vorher wird die bisherige Datenbank im Datenordner gesichert."
          action="Sicherung auswählen …"
          accept={() => run("restore")}
          cancel={() => set(false)}
        />
      )}
    </section>
  );
}
