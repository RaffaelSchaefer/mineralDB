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
  DataBarHorizontal20Regular,
  ChevronRight16Regular,
} from "@fluentui/react-icons";
import CompositionChart from "./CompositionChart";
import FactFieldPicker from "./FactFieldPicker";
import { fieldLabel, type FactField } from "./factFields";
import { dates as referenceDates, mineralInfo } from "./mineralInfo";

type Info = NonNullable<ReturnType<typeof mineralInfo>>;

function referenceName(entry: Info["entry"]) {
  if (language() === "de" || !entry.english) return entry.name;
  return entry.english.replace(/^[a-z]/, (c) => c.toUpperCase());
}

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

function Source({ info }: { info: Info }) {
  const { entry, book, code, extra, chemistry } = info;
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
        <strong>
          {referenceName(entry)} · {entry.id}
        </strong>
        <p>
          {t(
            "Referenzdaten zur Mineralart. Deine Stufe kann davon abweichen. Die Angaben werden offline geladen.",
            "Offline reference data for the mineral species. Your specimen may differ.",
          )}
        </p>
        <ul>
          <li>
            Wikidata · {t("Grunddaten vom", "Basic properties as of")}{" "}
            {dates.catalogue}
            {extra &&
              t(
                ", IMA und Kristallographie vom ",
                ", IMA and crystallography as of ",
              ) + dates.properties}
          </li>
          {language() === "en" && entry.english && (
            <li>Wikidata · English name as of {dates.english}</li>
          )}
          {code && (
            <li>
              {t(
                "Systematik · Wikidata und Wikipedia (de), Stand",
                "Classification · Wikidata and German Wikipedia as of",
              )}{" "}
              {dates.classifications}.{" "}
              {t(
                "Eine Lapis-Gruppe kann mehrere Minerale enthalten.",
                "A Lapis group may include several minerals.",
              )}
            </li>
          )}
          {extra?.revision && (
            <li>
              Wikipedia (de) ·{" "}
              {t("Infobox Mineral, Version", "Mineral infobox, revision")}{" "}
              {extra.revision} · CC BY-SA 4.0
              {language() === "en" &&
                " · Some descriptions are shown in the original German."}
            </li>
          )}
          {chemistry && (
            <li>{t("Elementmassen", "Atomic weights")} · CIAAW 2024</li>
          )}
          {book && (
            <li>
              Handbook of Mineralogy · {book.source}.pdf ·{" "}
              {t(
                "Dichte, Gitterparameter und Z",
                "Density, unit cell parameters and Z",
              )}
              {book.optics &&
                t(", optische Eigenschaften", ", optical properties")}
            </li>
          )}
          {(entry.id === "Q171917" || entry.id === "Q178397") && (
            <li>{t("Mohs-Skala", "Mohs scale")} · US National Park Service</li>
          )}
        </ul>
        <p>
          {t(
            "Weitere Nachweise unter „Einstellungen → Allgemein → Lizenzhinweise“.",
            "For more sources, see Settings → General → License notices.",
          )}
        </p>
      </PopoverSurface>
    </Popover>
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
}: {
  name: string;
  fields: FactField[];
  setFields: (fields: FactField[]) => void;
}) {
  const info = mineralInfo(name, fields);
  if (!info) return null;
  const { entry, groups } = info;
  const data = fields.includes("composition") && info.chemistry;
  return (
    <article className="mineralFacts" key={entry.id}>
      <div className="detailHeading">
        <h2>{t("Kenndaten", "Mineral properties")}</h2>
        {referenceName(entry).toLowerCase() !== name.trim().toLowerCase() && (
          <span className="mineralAlias">{referenceName(entry)}</span>
        )}
        <div className="factActions">
          <FactFieldPicker compact fields={fields} save={setFields} />
          <Source info={info} />
        </div>
      </div>
      {groups.map((group) => (
        <dl key={group[0].field}>
          {group.map(({ field, label, value }) => (
            <div
              key={field}
              className={
                field === "cell" ||
                (field === "formula" && value.length > 10) ||
                value.length > 34
                  ? "longFact"
                  : undefined
              }
            >
              <dt>{label}</dt>
              <FactValue field={field} value={value} system={entry.system} />
            </div>
          ))}
        </dl>
      ))}
      {data && <CompositionPanel data={data} />}
      {!groups.length && !data && (
        <p>
          {fields.length
            ? t(
                "Für dieses Mineral sind die ausgewählten Werte nicht hinterlegt.",
                "The selected properties are unavailable for this mineral.",
              )
            : t("Keine Felder ausgewählt.", "No fields selected.")}{" "}
          {t(
            "Über „Felder“ kannst du die Anzeige für alle Stufen ändern.",
            "Use “Fields” to change the display for all specimens.",
          )}
        </p>
      )}
    </article>
  );
}
