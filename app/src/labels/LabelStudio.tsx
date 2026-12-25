import { t } from "../i18n.ts";
import { Activity, useEffect, useMemo, useState, useRef } from "react";
import {
  Button,
  Spinner,
  Menu,
  MenuTrigger,
  MenuPopover,
  MenuList,
  MenuItem,
} from "@fluentui/react-components";
import {
  Add20Regular,
  ArrowExport20Regular,
  ArrowImport20Regular,
  Copy20Regular,
  Delete20Regular,
  Edit20Regular,
  MoreHorizontal20Regular,
  Rename20Regular,
  Star20Regular,
  Star20Filled,
  PaintBrush20Regular,
  Print20Regular,
  Dismiss16Regular,
} from "@fluentui/react-icons";
import { queued, type Job, type QueueEntry, type Order } from "./order";
import { migrateDesigns } from "./migrate";
import { number, request } from "../api";
import { Confirm } from "../shared";
import { Artwork } from "./Artwork";
import { arrange, defaultCaption, drawLabel, presets } from "./design";
import { loadFonts, type Metrics } from "./fonts";
import LabelEditor from "./LabelEditor";
import PrintSetup from "./PrintSetup";
import { Modal, sample } from "./UI";
import {
  type Draft,
  type Saved,
  builtin,
  designKey,
  designName,
  importDesign,
  readLibrary,
  type Library,
  nameError,
  unusedName,
} from "./templates";
import "./labels.css";
import "./studio.css";

function Thumbnail({ draft, metrics }: { draft: Draft; metrics: Metrics }) {
  const { design, sheet } = draft;
  const { marks } = drawLabel(
    draft,
    arrange(design, sheet),
    sample(),
    metrics.measure,
  );
  return (
    <div className="designThumb">
      <div
        className="labelPaper"
        style={{
          aspectRatio: sheet.width / sheet.height,
          width: "min(86cqw, " + (76 * sheet.width) / sheet.height + "cqh)",
          background: design.paper,
        }}
      >
        <svg aria-hidden="true" viewBox={`0 0 ${sheet.width} ${sheet.height}`}>
          <Artwork marks={marks} logo={design.logo} />
        </svg>
      </div>
    </div>
  );
}

type Manage = {
  action: "Umbenennen" | "Duplizieren" | "Löschen";
  draft: Saved;
};
type Props = {
  keep: (order: Order) => void;
  order?: Order;
  print: boolean;
  initialId: number | null;
  collection: () => void;
  mark: (dirty: boolean) => void;
  guard: (action: () => void) => void;
};
type Initial = { job: Job; library: Library; metrics: Metrics };

async function load(): Promise<Initial> {
  const [entries, library, metrics] = await Promise.all([
    request<QueueEntry[]>("labelQueue"),
    migrateDesigns()
      .then(() => request<unknown>("labelLibrary"))
      .then(readLibrary),
    loadFonts().catch(() => {
      throw new Error(
        t(
          "Die Schriften konnten nicht geladen werden.",
          "The fonts could not be loaded.",
        ),
      );
    }),
  ]);
  return { job: queued(entries), library, metrics };
}

export default function LabelStudio(props: Props) {
  const [initial, setInitial] = useState<Initial>();
  const [error, warn] = useState("");
  const [attempt, retry] = useState(0);
  useEffect(() => {
    let live = true;
    void load().then(
      (data) => {
        if (live) setInitial(data);
      },
      (reason) => {
        if (live) warn(String(reason));
      },
    );
    return () => {
      live = false;
    };
  }, [attempt]);
  if (error)
    return (
      <div className="empty" role="alert">
        {error}
        <Button
          onClick={() => {
            warn("");
            retry(attempt + 1);
          }}
        >
          {t("Erneut versuchen", "Try again")}
        </Button>
      </div>
    );
  if (!initial)
    return (
      <Spinner label={t("Etiketten werden geladen …", "Loading labels …")} />
    );
  return <Studio {...props} initial={initial} />;
}

function Studio({
  initial,
  order,
  keep,
  print,
  initialId,
  collection,
  mark,
  guard,
}: Props & { initial: Initial }) {
  const {
    metrics,
    library: { unreadable },
  } = initial;
  const [job, setJob] = useState(initial.job);
  const [library, setLibrary] = useState(initial.library.templates);
  const [favorite, favor] = useState(initial.library.favorite);
  const [saving, setSaving] = useState(false);
  const [reading, setReading] = useState(false);
  const busy = saving || reading;
  const importFile = useRef<HTMLInputElement>(null);
  const [chosen, choose] = useState(order?.design ?? favorite);
  function select(key: string) {
    choose(key);
    if (order && order.design !== key) keep({ ...order, design: key });
  }
  const [previewRow, setPreviewRow] = useState(0);
  const [printing, setPrinting] = useState(print);
  const [edited, edit] = useState<Draft>();
  const [manage, setManage] = useState<Manage>();
  const [name, setName] = useState("");
  const [error, warn] = useState("");
  const [message, tell] = useState("");
  const caption = defaultCaption();
  const standardDesigns = useMemo(
    () =>
      presets
        .filter((p) => p !== "Leere Fläche")
        .map((p) => builtin(p, caption)),
    [caption],
  );
  const fallback = standardDesigns[0];
  const designs = useMemo(
    () => [...library, ...standardDesigns],
    [library, standardDesigns],
  );
  const standard = designs.find((d) => designKey(d) === favorite) ?? fallback;
  const selected = designs.find((d) => designKey(d) === chosen) ?? standard;
  const jobReady = job.ids.length > 0;
  const nameIssue =
    manage &&
    nameError(
      name,
      library,
      manage.action === "Umbenennen" ? manage.draft.name : undefined,
    );
  const manageLabel =
    manage?.action === "Umbenennen"
      ? t("Umbenennen", "Rename")
      : t("Duplizieren", "Duplicate");
  async function store(list: Saved[], preferred = favorite) {
    if (saving) return false;
    setSaving(true);
    try {
      await request("storeLabelLibrary", {
        document: {
          version: 1,
          templates: list,
          favorite: preferred,
          unreadable,
        },
      });
      setLibrary(list);
      favor(preferred);
      warn("");
      return true;
    } catch (reason) {
      warn(
        t(
          "Das Design konnte nicht gespeichert werden. ",
          "The design could not be saved. ",
        ) + String(reason),
      );
      setManage(undefined);
      return false;
    } finally {
      setSaving(false);
    }
  }
  async function exportFile(document: unknown) {
    try {
      const path = await request<string | null>("exportLabelDesign", {
        document,
      });
      if (path) {
        warn("");
        tell(t("Datei gespeichert in ", "File saved to ") + path);
      }
    } catch (reason) {
      warn(String(reason));
    }
  }
  async function loadFile(file: File) {
    if (busy) return;
    setReading(true);
    try {
      if (file.size > 2 * 1024 * 1024)
        throw new Error(
          t(
            "Die Datei darf höchstens 2 MB groß sein.",
            "Choose a file up to 2 MB.",
          ),
        );
      const imported = importDesign(JSON.parse(await file.text()), library);
      if (imported.design.logo) {
        const image = new Image();
        image.src = imported.design.logo;
        await image.decode();
      }
      await update(imported);
    } catch (reason) {
      warn(
        reason instanceof SyntaxError
          ? t(
              "Die Datei enthält kein gültiges JSON.",
              "This file does not contain valid JSON.",
            )
          : String(reason),
      );
    } finally {
      setReading(false);
    }
  }
  async function update(value: Saved, original?: string) {
    const next = original
      ? library.map((entry) => (entry.name === original ? value : entry))
      : [value, ...library];
    const wasDefault =
      original !== undefined && favorite === "saved:" + original;
    if (!(await store(next, wasDefault ? designKey(value) : favorite))) return;
    if (!original || chosen === "saved:" + original || edited)
      select(designKey(value));
    setManage(undefined);
    edit(undefined);
    mark(false);
    tell(t(`„${value.name}“ gespeichert.`, `Saved “${value.name}”.`));
  }
  async function remove(d: Saved) {
    const key = designKey(d);
    const next = key === favorite ? designKey(fallback) : favorite;
    if (
      !(await store(
        library.filter((entry) => entry !== d),
        next,
      ))
    )
      return;
    if (chosen === key) select(next);
    setManage(undefined);
    tell(t(`„${d.name}“ gelöscht.`, `Deleted “${d.name}”.`));
  }
  function open(draft: Draft, index = 0) {
    setPreviewRow(index);
    warn("");
    tell("");
    edit(draft);
  }
  function switchTab(value: boolean) {
    tell("");
    setPrinting(value);
  }
  function useDesign(draft: Draft) {
    select(designKey(draft));
    switchTab(true);
  }
  function card(draft: Draft) {
    const id = designKey(draft);
    const active = draft === standard;
    const title = designName(draft);
    const own = draft.name !== undefined;
    const manageDesign = (action: Manage["action"]) => {
      setManage({ draft: draft as Saved, action });
      setName(
        action === "Duplizieren"
          ? unusedName(title + t(" – Kopie", " – Copy"), library)
          : title,
      );
    };
    return (
      <article className="designCard" key={id}>
        <button
          type="button"
          className="plain designOpen"
          aria-label={t(`${title} bearbeiten`, `Edit ${title}`)}
          onClick={() => open(draft)}
        >
          {metrics && <Thumbnail draft={draft} metrics={metrics} />}
          <span className="designTitle">
            <strong title={title}>{title}</strong>
            {active && <small>{t("Standard", "Default")}</small>}
          </span>
        </button>
        <div className="designActions tools">
          <Button
            size="small"
            appearance="subtle"
            icon={<Edit20Regular />}
            onClick={() => open(draft)}
          >
            {own ? t("Bearbeiten", "Edit") : t("Anpassen", "Customize")}
          </Button>
          {jobReady && (
            <Button
              size="small"
              appearance="subtle"
              onClick={() => useDesign(draft)}
            >
              {t("Verwenden", "Use")}
            </Button>
          )}
          <Button
            size="small"
            appearance="subtle"
            className="favoriteDesign"
            aria-label={
              active
                ? t(`${title} ist Standard`, `${title} is the default`)
                : t(`${title} als Standard`, `Set ${title} as default`)
            }
            title={
              active
                ? t("Standarddesign", "Default design")
                : t(
                    "Als Standard für neue Druckaufträge verwenden",
                    "Use as default for new print jobs",
                  )
            }
            aria-pressed={active}
            icon={active ? <Star20Filled /> : <Star20Regular />}
            onClick={async () => {
              if (await store(library, id)) {
                select(id);
                tell(
                  t(
                    `„${title}“ ist dein Standard für neue Druckaufträge.`,
                    `“${title}” is your default for new print jobs.`,
                  ),
                );
              }
            }}
          />
          {own && (
            <Menu>
              <MenuTrigger disableButtonEnhancement>
                <Button
                  size="small"
                  appearance="subtle"
                  aria-label={t(
                    `Optionen für ${title}`,
                    `Options for ${title}`,
                  )}
                  icon={<MoreHorizontal20Regular />}
                />
              </MenuTrigger>
              <MenuPopover>
                <MenuList>
                  <MenuItem
                    icon={<Rename20Regular />}
                    onClick={() => manageDesign("Umbenennen")}
                  >
                    {t("Umbenennen", "Rename")}
                  </MenuItem>
                  <MenuItem
                    icon={<Copy20Regular />}
                    onClick={() => manageDesign("Duplizieren")}
                  >
                    {t("Duplizieren", "Duplicate")}
                  </MenuItem>
                  <MenuItem
                    icon={<ArrowExport20Regular />}
                    onClick={() => exportFile({ version: 1, template: draft })}
                  >
                    {t("Design exportieren …", "Export design …")}
                  </MenuItem>
                  <MenuItem
                    icon={<Delete20Regular />}
                    onClick={() => manageDesign("Löschen")}
                  >
                    {t("Löschen", "Delete")}
                  </MenuItem>
                </MenuList>
              </MenuPopover>
            </Menu>
          )}
        </div>
      </article>
    );
  }
  return (
    <section className="labelEditor" inert={busy} aria-busy={busy}>
      {(error || message) && (
        <div role={error ? "alert" : "status"} className="labelNote">
          {error || message}
          <Button
            size="small"
            appearance="subtle"
            icon={<Dismiss16Regular />}
            aria-label={t("Hinweis schließen", "Dismiss message")}
            onClick={() => {
              warn("");
              tell("");
            }}
          />
        </div>
      )}
      {edited ? (
        <LabelEditor
          initial={edited}
          initialRow={previewRow}
          ids={jobReady ? job.ids : undefined}
          templates={library}
          metrics={metrics}
          mark={mark}
          save={(draft) => update(draft, edited.name)}
          back={() =>
            guard(() => {
              warn("");
              edit(undefined);
            })
          }
        />
      ) : (
        <>
          <div className="labelHeading studioHeading">
            <h1>{t("Etiketten", "Labels")}</h1>
            <div className="labelTabs">
              <button
                className="plain"
                aria-pressed={!printing}
                onClick={() => switchTab(false)}
              >
                <PaintBrush20Regular />
                Designs
              </button>
              <button
                className="plain"
                aria-pressed={printing}
                onClick={() => switchTab(true)}
              >
                <Print20Regular />
                {t("Druckauftrag", "Print job")}
                <span className="jobCount">{number(job.ids.length)}</span>
              </button>
            </div>
            {!printing && (
              <>
                <input
                  ref={importFile}
                  hidden
                  type="file"
                  accept=".json,application/json"
                  onChange={(event) => {
                    const file = event.target.files?.[0];
                    event.target.value = "";
                    if (file) void loadFile(file);
                  }}
                />
                <Button
                  appearance="subtle"
                  icon={<ArrowImport20Regular />}
                  onClick={() => importFile.current?.click()}
                  title={t("Design importieren …", "Import design …")}
                  aria-label={t("Design importieren …", "Import design …")}
                >
                  <span className="importDesignText">
                    {t("Importieren", "Import")}
                  </span>
                </Button>
                <Button
                  appearance="primary"
                  icon={<Add20Regular />}
                  onClick={() => open(builtin("Leere Fläche"))}
                >
                  {t("Neues Design", "New design")}
                </Button>
              </>
            )}
            {printing && jobReady && (
              <Button appearance="subtle" onClick={collection}>
                {t("Stufen hinzufügen", "Add specimens")}
              </Button>
            )}
          </div>
          {!printing && (
            <div className="designLibrary scroll">
              {unreadable.length > 0 && (
                <div role="alert" className="labelNote">
                  {t(
                    "Einige gespeicherte Designs sind nicht lesbar. Die Originaldaten bleiben erhalten.",
                    "Some saved designs are unreadable. The original data is preserved.",
                  )}
                  <Button onClick={() => exportFile({ unreadable })}>
                    {t("Originaldaten sichern …", "Save original data …")}
                  </Button>
                </div>
              )}
              {library.length === 0 && (
                <div className="firstDesign">
                  <h2>{t("Meine Designs", "My designs")}</h2>
                  <p>
                    {t(
                      "Starte mit einer leeren Fläche oder passe eine Vorlage an. Deine Designs werden mit der Sammlung gesichert.",
                      "Start with a blank canvas or customize a template. Your designs are backed up with your collection.",
                    )}
                  </p>
                </div>
              )}
              {library.length > 0 && (
                <>
                  <h2>{t("Meine Designs", "My designs")}</h2>
                  <div className="designCards">{library.map(card)}</div>
                </>
              )}
              <h2>{t("Vorlagen", "Templates")}</h2>
              <p>
                {t(
                  "Mit dem Stern legst du das Standarddesign für neue Druckaufträge fest.",
                  "Use the star to set the default design for new print jobs.",
                )}
              </p>
              <div className="designCards">{standardDesigns.map(card)}</div>
              {!jobReady && (
                <Button onClick={collection}>
                  {t(
                    "Stufen in der Sammlung auswählen",
                    "Select specimens in Collection",
                  )}
                </Button>
              )}
            </div>
          )}
          {printing && !jobReady && (
            <div className="empty">
              <h2>
                {t(
                  "Welche Stufen möchtest du beschriften?",
                  "Which specimens would you like to label?",
                )}
              </h2>
              <p>
                {t(
                  "Markiere Stufen in der Sammlung oder grenze die Treffer ein. Wähle anschließend „Zur Etikettenliste“.",
                  "Select specimens in Collection or narrow the results. Then choose “Add to label list”.",
                )}
              </p>
              <Button appearance="primary" onClick={collection}>
                {t("Stufen auswählen", "Select specimens")}
              </Button>
            </div>
          )}
        </>
      )}
      {jobReady && (
        <Activity mode={printing && !edited ? "visible" : "hidden"}>
          <PrintSetup
            job={job}
            changeJob={setJob}
            warn={warn}
            draft={selected}
            designs={designs}
            select={select}
            order={order}
            initialId={initialId}
            keep={keep}
            edit={(index, size) =>
              open(
                {
                  ...selected,
                  sheet: {
                    ...selected.sheet,
                    width: size.width,
                    height: size.height,
                  },
                },
                index,
              )
            }
            metrics={metrics}
          />
        </Activity>
      )}
      {manage &&
        (manage.action === "Löschen" ? (
          <Confirm
            title={t("Design löschen?", "Delete design?")}
            text={t(
              `„${manage.draft.name}“ wird aus der Sammlung entfernt.`,
              `“${manage.draft.name}” will be removed from this collection.`,
            )}
            cancel={() => setManage(undefined)}
            accept={() => remove(manage.draft)}
            action={t("Löschen", "Delete")}
          />
        ) : (
          <Modal label={manageLabel} close={() => setManage(undefined)}>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!nameIssue)
                  void update(
                    { ...manage.draft, name: name.trim() },
                    manage.action === "Umbenennen"
                      ? manage.draft.name
                      : undefined,
                  );
              }}
            >
              <h2>
                {manage.action === "Umbenennen"
                  ? t("Design umbenennen", "Rename design")
                  : t("Design duplizieren", "Duplicate design")}
              </h2>
              <label>
                {t("Designname", "Design name")}
                <input
                  className="labelText"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  maxLength={70}
                />
              </label>
              {nameIssue && <small role="alert">{nameIssue}</small>}
              <div className="tools">
                <Button type="button" onClick={() => setManage(undefined)}>
                  {t("Abbrechen", "Cancel")}
                </Button>
                <Button
                  type="submit"
                  appearance="primary"
                  disabled={!!nameIssue}
                >
                  {manageLabel}
                </Button>
              </div>
            </form>
          </Modal>
        ))}
    </section>
  );
}
