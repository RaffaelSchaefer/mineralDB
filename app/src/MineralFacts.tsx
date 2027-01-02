import { Crystal } from "./Crystal";
import { t, language } from "./i18n";
import { Fragment, useState } from "react";
import {
  Button,
  Popover,
  PopoverSurface,
  PopoverTrigger,
} from "@fluentui/react-components";
import {
  Info16Regular,
  Edit16Regular,
  Add16Regular,
  DataBarHorizontal20Regular,
  ChevronRight16Regular,
} from "@fluentui/react-icons";
import CompositionChart from "./CompositionChart";
import FactFieldPicker from "./FactFieldPicker";
import {
  classificationHint,
  editableFields,
  fieldLabel,
  type FactField,
} from "./factFields";
import { propertyText } from "./propertyText";
import {
  dates as referenceDates,
  mineralInfo,
  mineralReference,
} from "./mineralInfo";
import { catalogueName, type EditableFact } from "./mineralEdits";
import { MineralEditor } from "./MineralEditor";
import type { Meta, Notice } from "./api";

type Info = NonNullable<ReturnType<typeof mineralInfo>>;

function Hardness({ value }: { value: string }) {
  const [min, max = min] = value.replaceAll(",", ".").split("–").map(Number);
  const width = (step: number) => Math.min(100, Math.max(0, step * 100)) + "%";
  return (
    <dd>
      {value}
      <span className="mohsScale" aria-hidden="true">
        {Array.from({ length: 10 }, (_, i) => (
          <span key={i}>
            <span style={{ width: width(max - i) }} />
            <span style={{ width: width(min - i) }} />
          </span>
        ))}
      </span>
    </dd>
  );
}

function SourceRow({
  subject,
  source,
  detail,
}: {
  subject: string;
  source: string;
  detail?: string;
}) {
  return (
    <div>
      <dt>{subject}</dt>
      <dd>{source}</dd>
      {detail && <dd className="sourceDetail">{detail}</dd>}
    </div>
  );
}

function Source({ info }: { info: Info }) {
  const { entry, book, code, extra, chemistry, edit } = info;
  const dates = referenceDates();
  return (
    <Popover
      positioning={{
        position: "before",
        autoSize: "height",
        overflowBoundaryPadding: { top: 36, bottom: 8 },
      }}
    >
      <PopoverTrigger disableButtonEnhancement>
        <Button
          size="small"
          appearance="subtle"
          icon={<Info16Regular />}
          aria-label={t("Quellen und Datenstand", "Sources and dates")}
          title={t("Quellen und Datenstand", "Sources and dates")}
        />
      </PopoverTrigger>
      <PopoverSurface
        className="mineralSource"
        aria-label={t("Quellen der Kenndaten", "Mineral property sources")}
        tabIndex={0}
      >
        <div className="sourceTitle">
          <h2>
            {entry ? catalogueName(entry, language() === "en") : info.name}
          </h2>
          {entry && <span>Wikidata {entry.id}</span>}
        </div>
        {edit && (
          <section className="personalFacts">
            <h3>
              <Edit16Regular aria-hidden="true" />
              {t("Eigene Angaben", "Custom values")}
            </h3>
            <dl>
              {editableFields.map((field) => {
                const value = edit.values[field];
                if (!value) return null;
                return (
                  <div key={field}>
                    <dt>{fieldLabel(field)}</dt>
                    <dd>
                      {propertyText(field, value)}
                      {field === "density" && "\u00a0g/cm³"}
                    </dd>
                  </div>
                );
              })}
            </dl>
            {edit.note && <p>{edit.note}</p>}
          </section>
        )}
        {(entry || chemistry) && (
          <section>
            <h3>{t("Quellen und Datenstand", "Sources and dates")}</h3>
            <dl className="sourceList">
              {entry && (
                <SourceRow
                  subject={t("Grunddaten", "Basic properties")}
                  source="Wikidata"
                  detail={dates.catalogue}
                />
              )}
              {language() === "en" && entry?.english && (
                <SourceRow
                  subject="English name"
                  source="Wikidata"
                  detail={dates.english}
                />
              )}
              {extra && (
                <SourceRow
                  subject={t(
                    "IMA und Kristallographie",
                    "IMA and crystallography",
                  )}
                  source="Wikidata"
                  detail={dates.properties}
                />
              )}
              {code && (
                <SourceRow
                  subject={t("Systematik", "Classification")}
                  source={t(
                    "Wikidata und Wikipedia (de)",
                    "Wikidata and German Wikipedia",
                  )}
                  detail={dates.classifications}
                />
              )}
              {extra?.revision && (
                <SourceRow
                  subject={t("Infobox Mineral", "Mineral infobox")}
                  source={t(
                    "Wikipedia (de), CC BY-SA 4.0",
                    "German Wikipedia, CC BY-SA 4.0",
                  )}
                  detail={t("Version ", "Revision ") + extra.revision}
                />
              )}
              {book && (
                <SourceRow
                  subject={
                    t(
                      "Dichte, Gitterparameter und Z",
                      "Density, unit cell parameters and Z",
                    ) +
                    (book.optics
                      ? t(", optische Eigenschaften", ", optical properties")
                      : "")
                  }
                  source={"Handbook of Mineralogy, " + book.source + ".pdf"}
                />
              )}
              {(entry?.id === "Q171917" || entry?.id === "Q178397") && (
                <SourceRow
                  subject={t("Mohs-Skala", "Mohs scale")}
                  source="US National Park Service"
                />
              )}
              {chemistry && (
                <SourceRow
                  subject={t("Elementmassen", "Atomic weights")}
                  source="CIAAW"
                  detail="2024"
                />
              )}
            </dl>
          </section>
        )}
        {entry && (
          <div className="sourceNotes">
            <p>
              {t(
                "Die Offline-Daten gelten für die Mineralart. Deine Stufe kann davon abweichen.",
                "Offline data refers to the mineral species. Your specimen may differ.",
              )}
              {code?.lapisGroup &&
                t(
                  " Eine Lapis-Gruppe kann mehrere Minerale enthalten.",
                  " A Lapis group may include several minerals.",
                )}
              {language() === "en" &&
                extra?.revision &&
                " Some descriptions are shown in the original German."}
            </p>
            <p>
              {t(
                "Einstellungen → Allgemein → Lizenzhinweise",
                "Settings → General → License notices",
              )}
            </p>
          </div>
        )}
      </PopoverSurface>
    </Popover>
  );
}

function PossibleSpecies({
  matches,
  expanded,
}: {
  matches: Info["matches"];
  expanded: boolean;
}) {
  const names = matches.map((m) => catalogueName(m, language() === "en"));
  const stem = names[0].slice(0, names[0].lastIndexOf("-") + 1);
  const sameStem = stem && names.every((name) => name.startsWith(stem));
  return (
    <details className="possibleSpecies" open={expanded}>
      <summary>
        {names.length} {t("mögliche Zuordnungen", "possible matches")}
        <ChevronRight16Regular aria-hidden="true" />
      </summary>
      <ul>
        {names.map((name, index) => (
          <li key={matches[index].id}>
            {sameStem ? (
              <>
                {stem}
                <strong>{name.slice(stem.length)}</strong>
              </>
            ) : (
              name
            )}
          </li>
        ))}
      </ul>
    </details>
  );
}

function FactValue({
  field,
  value,
  system,
}: {
  field: FactField;
  value: string;
  system?: string;
}) {
  if (field === "formula")
    return (
      <dd className="formula">
        {value
          .replace(/\s*\*\s*(?=[^*]*H₂O)/gu, "·")
          .split(/(?=[([{·])/u)
          .map((part, i) => (
            <Fragment key={i}>
              {i > 0 && <wbr />}
              {part}
            </Fragment>
          ))}
      </dd>
    );
  if (field === "mohs") return <Hardness value={value} />;
  return (
    <dd>
      {field === "system" && system && <Crystal system={system} />}
      {value}
    </dd>
  );
}

function CompositionPanel({ data }: { data: NonNullable<Info["chemistry"]> }) {
  const [expanded, expand] = useState(false);
  return (
    <div className="factDiagram">
      <button
        type="button"
        className="plain factToggle"
        aria-expanded={expanded}
        onClick={() => expand(!expanded)}
      >
        <DataBarHorizontal20Regular />
        {fieldLabel("composition")}
        <ChevronRight16Regular />
      </button>
      {expanded && (
        <div className="factGraphic">
          <CompositionChart data={data} />
        </div>
      )}
    </div>
  );
}

export default function MineralFacts({
  name,
  fields,
  setFields,
  meta,
  refresh,
  notify,
}: {
  name: string;
  fields: FactField[];
  setFields: (fields: FactField[]) => void;
  meta: Meta;
  refresh: () => void;
  notify: Notice;
}) {
  const [editing, open] = useState<EditableFact | "all">();
  if (!name.trim()) return null;
  const info = mineralInfo(name, fields, meta.mineralEdits);
  const mineral = info ?? mineralReference(name, meta.mineralEdits);
  const { entry, matches, edit } = mineral;
  const display = entry
    ? catalogueName(entry, language() === "en")
    : mineral.name;
  const groups = info?.groups ?? [];
  const data = fields.includes("composition") && info?.chemistry;
  const ambiguous = matches.length > 1;
  const pencil = t("Eigener Wert", "Custom value");
  return (
    <article className="mineralFacts">
      <div
        className={info ? "detailHeading factValuesHeading" : "detailHeading"}
      >
        <h2>{t("Kenndaten", "Mineral properties")}</h2>
        {entry && display.toLowerCase() !== name.trim().toLowerCase() && (
          <span className="mineralAlias">{display}</span>
        )}
        {(info || ambiguous) && (
          <div className="factActions">
            <Button
              size="small"
              appearance="subtle"
              className="editFactsButton"
              icon={info ? <Edit16Regular /> : <Add16Regular />}
              onClick={() => open("all")}
            >
              {info
                ? t("Werte ändern", "Edit values")
                : t("Werte ergänzen", "Add values")}
            </Button>
            {info && (
              <>
                <FactFieldPicker compact fields={fields} save={setFields} />
                <Source info={info} />
              </>
            )}
          </div>
        )}
      </div>
      {!info && (
        <p>
          {ambiguous
            ? t(
                "„" +
                  name +
                  "“ ist mehrdeutig. Eigene Werte gelten nur für diesen Namen.",
                "“" +
                  name +
                  "” has several matches. Custom values apply only to this name.",
              )
            : t(
                "Für „" + name + "“ gibt es im Verzeichnis keinen Eintrag.",
                "There is no catalogue entry for “" + name + "”.",
              )}
        </p>
      )}
      {edit && !entry && (
        <p>
          {t(
            "Eigene Angaben nur für „" + display + "“.",
            "Custom values for “" + display + "” only.",
          )}{" "}
          {matches.length === 1 &&
            t(
              "Neuer Katalogtreffer. Prüfe die Zuordnung unter „Werte ändern“.",
              "New catalogue match. Review it under “Edit values”.",
            )}
        </p>
      )}
      {groups.map((group) => (
        <dl key={group[0].field}>
          {group.map(({ field, label, value, mineralClass }) => {
            const own = editableFields.find(
              (k) => k === field && edit?.values[k],
            );
            return (
              <div
                key={field}
                className={
                  mineralClass ||
                  field === "cell" ||
                  (field === "formula" && value.length > 10) ||
                  value.length > 34
                    ? "longFact"
                    : undefined
                }
              >
                <dt>
                  {label}
                  {own && (
                    <Button
                      size="small"
                      appearance="subtle"
                      className="ownFact"
                      title={pencil}
                      aria-label={
                        label +
                        " · " +
                        t("Eigenen Wert bearbeiten", "Edit custom value")
                      }
                      icon={<Edit16Regular />}
                      onClick={() => open(own)}
                    />
                  )}
                </dt>
                <FactValue
                  field={field}
                  value={mineralClass ? value + " – " + mineralClass : value}
                  system={mineral.values.system}
                />
              </div>
            );
          })}
        </dl>
      ))}
      {data && <CompositionPanel data={data} />}
      {info && !groups.length && !data && (
        <p>
          {classificationHint(fields) ??
            (fields.length
              ? t(
                  "Für dieses Mineral sind die ausgewählten Werte nicht hinterlegt.",
                  "The selected properties are unavailable for this mineral.",
                )
              : t("Keine Felder ausgewählt.", "No fields selected."))}{" "}
          {t(
            "Über „Felder“ kannst du die Anzeige für alle Stufen ändern.",
            "Use “Fields” to change the display for all specimens.",
          )}
        </p>
      )}
      {ambiguous && <PossibleSpecies matches={matches} expanded={!edit} />}
      {!info && !ambiguous && (
        <Button
          appearance="subtle"
          className="addFacts"
          icon={<Add16Regular />}
          onClick={() => open("all")}
        >
          {t("Kenndaten ergänzen", "Add properties")}
        </Button>
      )}
      {editing && (
        <MineralEditor
          initialField={editing === "all" ? undefined : editing}
          mineral={mineral}
          fields={fields}
          meta={meta}
          refresh={refresh}
          notify={notify}
          close={() => open(undefined)}
        />
      )}
    </article>
  );
}
