import { t } from "./i18n";
import LanguagePicker from "./LanguagePicker";
import { migrateDesigns } from "./labels/migrate";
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
  tabLabel,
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
  const modifier = /Mac/.test(navigator.platform) ? "⌘" : t("Strg", "Ctrl");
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
      // Auch eine sofort nach dem Start erstellte Sicherung enthält die bisherigen Designs.
      if (action === "backup" || action === "restore") await migrateDesigns();
      const path = await request<string | null>(action);
      if (!path) return;
      if (action === "restore" || action === "chooseFolder")
        refresh(action === "restore");
      if (action !== "chooseFolder")
        notify(
          {
            backup: t("Sicherung gespeichert in ", "Backup saved to "),
            restore: t(
              "Wiederhergestellt. Vorherige Sammlung gesichert in ",
              "Collection restored. Previous collection backed up to ",
            ),
            saveUnassigned: t(
              "Excel-Liste gespeichert in ",
              "Excel spreadsheet saved to ",
            ),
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
      case "language":
        return (
          <LanguagePicker
            value={prefs.language}
            describedBy="hint-language"
            change={(language) => setPrefs({ ...prefs, language })}
          />
        );
      case "theme":
        return (
          <div
            className="themeOptions"
            role="radiogroup"
            aria-label={title}
            aria-describedby="hint-theme"
          >
            {Object.entries(themes()).map(([theme, label]) => (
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
            {sizes().map((size, index) => (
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
            {t("Rundgang starten", "Take a tour")}
          </Button>
        );
      case "chooseFolder":
        return (
          <Button
            icon={<FolderOpen20Regular />}
            disabled={busy}
            onClick={() => run(id)}
          >
            {t("Ordner wählen", "Choose folder")}
          </Button>
        );
      case "indexPhotos":
        return (
          <Button
            icon={<ArrowSync20Regular />}
            disabled={busy || !meta.folder || !meta.count}
            onClick={indexPhotos}
          >
            {t("Fotos zuordnen", "Match photos")}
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
              ? t("Excel-Datei wird erstellt …", "Creating Excel file…")
              : id === "export"
                ? t("Als Excel exportieren", "Export to Excel")
                : t("Offene Fotos exportieren", "Export unmatched photos")}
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
            {t("Jetzt sichern", "Back up now")}
          </Button>
        );
      case "restore":
        return (
          <Button
            icon={<History20Regular />}
            disabled={busy}
            onClick={() => set(true)}
          >
            {t("Wiederherstellen", "Restore")}
          </Button>
        );
      case "import":
        return (
          <Button
            disabled={busy}
            icon={<ArrowImport20Regular />}
            onClick={startImport}
          >
            {t("ODS importieren", "Import ODS")}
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
    const hasLabel =
      id === "showHidden" || (id !== "theme" && id !== "size" && id in prefs);
    return (
      <div className="settingRow" key={id}>
        <div className="settingInfo">
          {Icon && <Icon aria-hidden="true" />}
          <div>
            {hasLabel ? (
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
                {meta.folder ??
                  t("Noch kein Ordner gewählt.", "No folder selected.")}
              </p>
            )}
            <p id={"hint-" + id}>
              {mark(
                id === "mapEnabled" && !prefs.mapEnabled
                  ? t(
                      "Aktiviere die Karte, um Fundorte anzuzeigen und die Fundorterkennung zu nutzen.",
                      "Enable the map to view localities and use locality suggestions.",
                    )
                  : (hint ?? ""),
              )}
            </p>

            {id === "showHidden" && (
              <p>
                {number(meta.photos)}{" "}
                {meta.photos === 1
                  ? t(
                      "Stufe mit sichtbaren Fotos",
                      "specimen with visible photos",
                    )
                  : t(
                      "Stufen mit sichtbaren Fotos",
                      "specimens with visible photos",
                    )}{" "}
                · {number(meta.refs)}{" "}
                {t("mit alten Fotoverweisen", "with original photo references")}
              </p>
            )}
            {(id === "import" || id === "export") && (
              <p>
                Mineralien.sqlite · {number(meta.count)}{" "}
                {meta.count === 1
                  ? t("Stufe", "specimen")
                  : t("Stufen", "specimens")}{" "}
                · {number(meta.places.length)}{" "}
                {meta.places.length === 1
                  ? t("Fundort", "locality")
                  : t("Fundorte", "localities")}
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
            <h1 id="settings-title">{t("Einstellungen", "Settings")}</h1>
            <SearchBox
              input={{ ref: search }}
              aria-label={t("Einstellungen durchsuchen", "Search settings")}
              placeholder={t("Einstellungen durchsuchen", "Search settings")}
              contentAfter={!query ? <kbd>{modifier} F</kbd> : undefined}
              dismiss={
                query
                  ? { "aria-label": t("Suche löschen", "Clear search") }
                  : null
              }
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
                {t("Zurück zu", "Back to")} {tabLabel(tab)}
              </Button>
              <output>
                {number(resultCount)}{" "}
                {t(
                  "Treffer in allen Bereichen",
                  resultCount === 1
                    ? "result across all sections"
                    : "results across all sections",
                )}
              </output>
            </div>
          ) : (
            <TabList
              aria-label={t("Einstellungsbereiche", "Settings sections")}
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
                    {tabLabel(name)}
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
              <section key={group.rows[0].id} className="settingsGroup">
                <h2>
                  {searching && !tabLabel(group.tab).includes(group.title) && (
                    <span>{tabLabel(group.tab)} › </span>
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
            <h2>
              {t("Keine passende Einstellung gefunden", "No matching settings")}
            </h2>
            <p>
              {t(
                "Probiere einen kürzeren Begriff wie „Karte“, „Fotos“ oder „Schrift“.",
                "Try a shorter term such as “map”, “photos” or “font”.",
              )}
            </p>
          </div>
        )}
      </div>
      {confirm && (
        <Confirm
          title={t("Sammlung wiederherstellen?", "Restore collection?")}
          text={t(
            "Die Sicherung ersetzt alle Stufen, Fotopfade, Etikettendesigns und die Etikettenliste. Ältere Sicherungen enthalten keine Etikettendaten. Vorher wird die aktuelle Datenbank im Datenordner gesichert.",
            "The backup will replace all specimens, photo paths, label designs and the label list. Older backups contain no label data. The current database will be backed up in the data folder first.",
          )}
          action={t("Sicherung auswählen …", "Select backup…")}
          accept={() => run("restore")}
          cancel={() => set(false)}
        />
      )}
    </section>
  );
}
