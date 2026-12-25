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

// Schematische Kristallformen. Außenkanten, sichtbare Innenkanten, Seitenfläche.
const crystals: Record<string, string[]> = {
  kubisch: [
    "M12 2 21 7v10l-9 5-9-5V7Z",
    "M3 7l9 5 9-5M12 12v10",
    "M12 12l9-5v10l-9 5Z",
  ],
  tetragonal: [
    "M12 1 19 5v14l-7 4-7-4V5Z",
    "M5 5l7 4 7-4M12 9v14",
    "M12 9l7-4v14l-7 4Z",
  ],
  orthorhombisch: [
    "M8 3 22 8v9l-6 4-14-5V7Z",
    "M2 7l14 5 6-4M16 12v9",
    "M16 12l6-4v9l-6 4Z",
  ],
  trigonal: [
    "M9 3 22 6l-4 12-4 3-12-3L6 6Z",
    "M6 6l12 3 4-3M18 9l-4 12",
    "M18 9l4-3-4 12-4 3Z",
  ],
  hexagonal: [
    "M8 2h8l5 4v12l-5 4H8l-5-4V6Z",
    "M3 6l5 4h8l5-4M8 10v12M16 10v12",
    "M16 10l5-4v12l-5 4Z",
  ],
  monoklin: [
    "M15 2 22 6l-6 12-7 4-7-4 6-12Z",
    "M8 6l7 4 7-4M15 10 9 22",
    "M15 10l7-4-6 12-7 4Z",
  ],
  triklin: [
    "M12 2 22 5l-4 12-6 5-10-3L6 7Z",
    "M6 7l10 3 6-5M16 10l-4 12",
    "M16 10l6-5-4 12-6 5Z",
  ],
};

function referenceName(entry: Info["entry"]) {
  if (language() === "de" || !entry.english) return entry.name;
  return entry.english.replace(/^[a-z]/, (c) => c.toUpperCase());
}

function Crystal({ system }: { system: string }) {
  const shape = crystals[system];
  if (!shape) return null;
  return (
    <svg
      className="crystal"
      viewBox="0 0 24 24"
      stroke="currentColor"
      strokeWidth="1.45"
      strokeLinejoin="round"
      fill="currentColor"
      aria-hidden="true"
    >
      <path d={shape[0]} fillOpacity=".08" />
      <path d={shape[1]} fill="none" />
      <path d={shape[2]} fillOpacity=".19" stroke="none" />
    </svg>
  );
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
