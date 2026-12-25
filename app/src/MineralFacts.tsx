import { Fragment, lazy, Suspense, useState, type ReactNode } from "react";
import {
  Button,
  Spinner,
  Popover,
  PopoverSurface,
  PopoverTrigger,
} from "@fluentui/react-components";
import {
  Info16Regular,
  Cube20Regular,
  DataBarHorizontal20Regular,
  DataLine20Regular,
  DataHistogram20Regular,
  ChevronRight16Regular,
} from "@fluentui/react-icons";
import FactFieldPicker from "./FactFieldPicker";
import { fieldLabels, type FactField } from "./factFields";
import { dates, mineralInfo } from "./mineralInfo";

const Morphology = lazy(() => import("./morphology/Morphology"));
const CompositionChart = lazy(() => import("./CompositionChart"));
const PatternChart = lazy(() => import("./PatternChart"));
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
  const { entry, pattern, code, extra, chemistry } = info;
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
          aria-label="Quellen und Datenstand"
          title="Quellen und Datenstand"
        />
      </PopoverTrigger>
      <PopoverSurface
        className="mineralSource"
        aria-label="Quellen der Kenndaten"
        tabIndex={0}
      >
        <strong>
          {entry.name} · {entry.id}
        </strong>
        <p>
          Referenzdaten zur Mineralart. Deine Stufe kann davon abweichen. Die
          Angaben werden offline geladen.
        </p>
        <ul>
          <li>
            Wikidata · Grunddaten vom {dates.catalogue}
            {extra && ", IMA und Kristallographie vom " + dates.properties}
          </li>
          {code && (
            <li>
              Systematik · Wikidata und Wikipedia (de), Stand{" "}
              {dates.classifications}. Eine Lapis-Gruppe kann mehrere Minerale
              enthalten.
            </li>
          )}
          {extra?.revision && (
            <li>
              Wikipedia (de) · Infobox Mineral, Version {extra.revision} · CC
              BY-SA 4.0
            </li>
          )}
          {chemistry && <li>Elementmassen · CIAAW 2024</li>}
          {pattern && (
            <li>
              Handbook of Mineralogy · {pattern.source}.pdf · Dichte,
              Gitterparameter, Z und Messreihen
            </li>
          )}
          {(entry.id === "Q171917" || entry.id === "Q178397") && (
            <li>Mohs-Skala · US National Park Service</li>
          )}
        </ul>
        <p>
          Weitere Nachweise unter „Einstellungen → Allgemein → Lizenzhinweise“.
        </p>
      </PopoverSurface>
    </Popover>
  );
}

function FactValue({ field, value }: { field: FactField; value: string }) {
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
      {field === "system" && <Crystal system={value} />}
      {value}
    </dd>
  );
}

const diagrams = {
  morphology: Cube20Regular,
  composition: DataBarHorizontal20Regular,
  reflectance: DataLine20Regular,
  diffraction: DataHistogram20Regular,
};

function Panel({
  field,
  children,
}: {
  field: keyof typeof diagrams;
  children: ReactNode;
}) {
  const [expanded, expand] = useState(false);
  const Icon = diagrams[field];
  return (
    <div className="factDiagram">
      <button
        type="button"
        className="plain factToggle"
        aria-expanded={expanded}
        onClick={() => expand(!expanded)}
      >
        <Icon />
        {fieldLabels[field]}
        <ChevronRight16Regular />
      </button>
      {expanded && (
        <div className="factGraphic">
          <Suspense fallback={<Spinner size="small" label="Wird geladen …" />}>
            {children}
          </Suspense>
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
  const { entry, groups, diagrams: visible, chemistry, pattern } = info;
  return (
    <article className="mineralFacts" key={entry.id}>
      <div className="detailHeading">
        <h2>Kenndaten</h2>
        {entry.name.toLowerCase() !== name.trim().toLowerCase() && (
          <span className="mineralAlias">{entry.name}</span>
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
              <FactValue field={field} value={value} />
            </div>
          ))}
        </dl>
      ))}
      {visible.morphology && (
        <Panel field="morphology">
          <Morphology name={entry.name} id={entry.id} system={entry.system} />
        </Panel>
      )}
      {visible.composition && chemistry && (
        <Panel field="composition">
          <CompositionChart data={chemistry} />
        </Panel>
      )}
      {visible.reflectance && pattern && (
        <Panel field="reflectance">
          <PatternChart kind="reflectance" pattern={pattern} />
        </Panel>
      )}
      {visible.diffraction && pattern && (
        <Panel field="diffraction">
          <PatternChart kind="diffraction" pattern={pattern} />
        </Panel>
      )}
      {!groups.length && !Object.values(visible).some(Boolean) && (
        <p>
          {fields.length
            ? "Für dieses Mineral sind die ausgewählten Werte nicht hinterlegt."
            : "Keine Felder ausgewählt."}{" "}
          Über „Felder“ kannst du die Anzeige für alle Stufen ändern.
        </p>
      )}
    </article>
  );
}
