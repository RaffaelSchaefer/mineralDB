import { Fragment } from "react";
import {
  Button,
  Popover,
  PopoverSurface,
  PopoverTrigger,
} from "@fluentui/react-components";
import { Info16Regular } from "@fluentui/react-icons";
import { mineralLookup, type Mineral } from "./minerals";
import data from "./minerals.json";

// Erst mit der ersten Detailansicht geladen, dann für alle Stufen wiederverwendet.
const lookup = mineralLookup(data.entries);
const date = data.date.split("-").reverse().join(".");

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

function Source({ entry }: { entry: Mineral }) {
  return (
    <Popover positioning="above-end" closeOnScroll>
      <PopoverTrigger disableButtonEnhancement>
        <Button
          size="small"
          appearance="subtle"
          icon={<Info16Regular />}
          iconPosition="after"
          aria-label="Wikidata – Quelle und Datenstand"
          title="Datenquelle und Stand anzeigen"
        >
          Wikidata
        </Button>
      </PopoverTrigger>
      <PopoverSurface
        className="mineralSource"
        aria-label="Quelle der Kenndaten"
        tabIndex={-1}
      >
        <strong>{entry.name}</strong>
        <small>
          Wikidata · {entry.id} · Stand {date}
        </small>
        <p>
          Die Angaben gelten für das Mineral. Sie werden offline nachgeschlagen
          und ändern deine Stufe nicht.
        </p>
        {(entry.id === "Q171917" || entry.id === "Q178397") && (
          <p>
            Die Mohs-Härte folgt der Referenzskala des US National Park Service.
          </p>
        )}
      </PopoverSurface>
    </Popover>
  );
}

export default function MineralFacts({ name }: { name: string }) {
  const entry = lookup(name);
  if (!entry) return null;
  const { formula, system, mohs } = entry;
  return (
    <article className="mineralFacts">
      <div className="detailHeading">
        <h2>Kenndaten</h2>
        {entry.name.toLowerCase() !== name.trim().toLowerCase() && (
          <span className="mineralAlias">{entry.name}</span>
        )}
        <Source entry={entry} />
      </div>
      <dl>
        {formula && (
          <div className={formula.length > 10 ? "longFormula" : undefined}>
            <dt>Formel</dt>
            <dd className="formula">
              {formula
                .replace(/\s*\*\s*(?=[^*]*H₂O)/gu, "·")
                .split(/(?=[([{·])/u)
                .map((part, i) => (
                  <Fragment key={i}>
                    {i > 0 && <wbr />}
                    {part}
                  </Fragment>
                ))}
            </dd>
          </div>
        )}
        {system && (
          <div>
            <dt>Kristallsystem</dt>
            <dd>
              <Crystal system={system} />
              {system}
            </dd>
          </div>
        )}
        {mohs && (
          <div>
            <dt>Mohs-Härte</dt>
            <Hardness value={mohs} />
          </div>
        )}
      </dl>
    </article>
  );
}
