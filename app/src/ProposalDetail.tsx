import { lazy, Suspense } from "react";
import {
  Button,
  Spinner,
  MessageBar,
  MessageBarBody,
} from "@fluentui/react-components";
import {
  ChevronRight16Regular,
  Info16Regular,
  LockClosed16Regular,
} from "@fluentui/react-icons";
import { amount, type Fields, type Meta, type Place } from "./api";
import { PlaceResults, specimens } from "./PlaceResults";
import { catalogue } from "./catalogue";
import { Crystal } from "./Crystal";
import { localizeError, t } from "./i18n";
import { mineralLookup } from "./minerals";
import { propertyText } from "./propertyText";
import {
  customDifferences,
  localityDifferences,
  privateFields,
  publicFields,
  wordChanges,
  type Entry,
  type LocalityReview,
  type Review,
} from "./proposalReview";
import { acquisitionKind, searchFieldLabel } from "./search";

const DesignPreview = lazy(() => import("./labels/DesignPreview"));
const PrintProposal = lazy(() => import("./labels/PrintProposal"));

const lookup = mineralLookup(catalogue);
type Field = (typeof publicFields)[number] | (typeof privateFields)[number];

function fieldName(field: Field) {
  switch (field) {
    case "code":
      return t("Nummer", "Number");
    case "source":
      return t("Quelle", "Source");
    case "year":
      return t("Jahr", "Year");
    case "price":
      return t("Preis", "Price");
    case "cents":
      return t("Wert", "Value");
    default:
      return searchFieldLabel(field);
  }
}

function value(fields: Fields, field: Field) {
  if (field === "cents") return amount(fields);
  return field === "kind" ? acquisitionKind(fields.kind) : fields[field];
}

export function specimen(entry: Review) {
  return entry.id === null ? entry.after : entry.before;
}

function emphasize(text: string, changes?: RegExpExecArray[]) {
  if (!changes?.length) return text;
  let start = 0;
  const parts = [];
  for (const word of changes) {
    parts.push(
      text.slice(start, word.index),
      <strong key={word.index}>{word[0]}</strong>,
    );
    start = word.index + word[0].length;
  }
  return [...parts, text.slice(start)];
}

function Comparison({ entry, fields }: { entry: Review; fields: Field[] }) {
  const { before, after, id } = entry;
  if (id === null)
    return (
      <dl className="proposalFacts">
        {fields.map((field) => (
          <div key={field}>
            <dt>{fieldName(field)}</dt>
            <dd>{value(after, field)}</dd>
          </div>
        ))}
      </dl>
    );
  return (
    <ComparisonTable
      rows={fields.map((field) => ({
        label: fieldName(field),
        old: value(before, field),
        next: value(after, field),
      }))}
      highlight
    />
  );
}

type Difference = { label: string; old: string; next: string };

function ComparisonTable({
  rows,
  highlight,
}: {
  rows: Difference[];
  highlight?: boolean;
}) {
  return (
    <table className="proposalComparison">
      <thead>
        <tr>
          <th scope="col">{t("Feld", "Field")}</th>
          <th scope="col">{t("Bisher", "Current")}</th>
          <th scope="col">{t("Vorgeschlagen", "Suggested")}</th>
        </tr>
      </thead>
      <tbody>
        {rows.map(({ label, old, next }) => {
          const changes = highlight ? wordChanges(old, next) : undefined;
          return (
            <tr key={label}>
              <th scope="row">{label}</th>
              <td>
                {emphasize(old, changes?.removed) || (
                  <span className="missingValue">
                    {t("Keine Angabe", "Not set")}
                  </span>
                )}
              </td>
              <td>
                {emphasize(next, changes?.added) || (
                  <span className="clearedValue">
                    {t("Wird entfernt", "Will be cleared")}
                  </span>
                )}
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

function LocalityDetail({
  review,
  place,
  related,
}: {
  review: LocalityReview;
  place?: Place;
  related: (target: Place | string) => void;
}) {
  const { before, after, stale } = review;
  const source = before.position_source;
  const removingSource = source && !after.position_source;
  const rows = localityDifferences(review);
  const count = specimens(before.specimens);
  return (
    <>
      <div className="reviewIdentity">
        <div className="reviewName">
          <h2>{before.name}</h2>
          <p>
            {t("Fundort", "Locality")} #{before.id}
            {before.country && " · " + before.country}
          </p>
        </div>
        {place && <PlaceResults place={place} related={related} />}
      </div>
      {stale ? (
        <MessageBar intent="warning" layout="multiline">
          <MessageBarBody>
            {t(
              "Die Fundortangaben oder die Zuordnung der Stufen stimmen nicht mehr sicher mit dem Vorschlag überein. Bitte deinen Assistenten um einen neuen Vorschlag.",
              "The locality details or the linked specimens could not be verified against this suggestion. Ask your assistant for a new suggestion.",
            )}
          </MessageBarBody>
        </MessageBar>
      ) : (
        <p>
          {before.specimens === 1
            ? t(
                "Die Änderung gilt für eine Stufe an diesem Fundort.",
                "This change applies to one specimen from this locality.",
              )
            : t(
                `Die Änderung gilt für alle ${count} an diesem Fundort.`,
                `This change applies to all ${count} from this locality.`,
              )}
        </p>
      )}
      {rows.length > 0 && <ComparisonTable rows={rows} />}
      {removingSource && !stale && (
        <p className="reviewNote">
          <Info16Regular />
          {source.undoable
            ? t(
                "Die automatische Zuordnung wird entfernt. „Rückgängig“ auf der Karte gilt danach nicht mehr für diesen Fundort.",
                "This removes the automatic match. Undo on the map will no longer affect this locality.",
              )
            : t(
                "Die automatische Zuordnung wird entfernt.",
                "This removes the automatic match.",
              )}
        </p>
      )}
    </>
  );
}

export function ProposalDetail({
  entry,
  meta,
  showSystem,
  open,
  related,
}: {
  entry: Entry;
  meta: Meta;
  showSystem: boolean;
  open: (id: number) => void;
  related: (target: Place | string) => void;
}) {
  if (entry.error !== undefined)
    return (
      <div className="proposalIssue">
        <h2>{t("Vorschlag nicht verfügbar", "Suggestion unavailable")}</h2>
        <MessageBar intent="warning">
          <MessageBarBody>{localizeError(entry.error)}</MessageBarBody>
        </MessageBar>
        <p>
          {t(
            "Du kannst diesen Vorschlag verwerfen oder deinen Assistenten um einen neuen bitten.",
            "Discard this suggestion or ask your assistant for a new one.",
          )}
        </p>
      </div>
    );
  if ("locality" in entry)
    return (
      <LocalityDetail
        review={entry.locality}
        place={meta.places.find((p) => p.id === entry.locality.before.id)}
        related={related}
      />
    );
  if ("design" in entry || "print" in entry)
    return (
      <Suspense fallback={<Spinner />}>
        {"design" in entry ? (
          <DesignPreview layout={entry.design} />
        ) : (
          <PrintProposal job={entry.print} />
        )}
      </Suspense>
    );
  const { id, before, after, duplicate, stale } = entry;
  const { mineral, code, place } = specimen(entry);
  const system = showSystem && lookup(mineral)?.system;
  const changed = (field: Field) => before[field] !== after[field];
  const fields = publicFields.filter(
    (field) =>
      changed(field) &&
      (id !== null || (field !== "code" && field !== "mineral")),
  );
  const financial = privateFields.filter(changed);
  const custom = customDifferences(entry.custom);
  const newMineral =
    changed("mineral") &&
    !meta.minerals.some(([name]) => name === after.mineral);
  const newPlace =
    changed("place") &&
    after.place &&
    !meta.places.some(({ name }) => name === after.place);
  return (
    <>
      <div className="reviewIdentity">
        {system && (
          <span
            className="reviewCrystal"
            title={
              t("Kristallsystem", "Crystal system") +
              ": " +
              propertyText("system", system)
            }
          >
            <Crystal system={system} />
          </span>
        )}
        <div className="reviewName">
          <h2>
            {mineral || t("Ohne Namen", "Unnamed")}
            {code && <span>{code}</span>}
          </h2>
          <p>
            {id === null
              ? t("Neue Stufe", "New specimen")
              : place || t("Ohne Fundort", "No locality")}
          </p>
        </div>
        {id !== null && (
          <Button
            appearance="subtle"
            icon={<ChevronRight16Regular />}
            iconPosition="after"
            onClick={() => open(id)}
          >
            {t("Stufe öffnen", "Open specimen")}
          </Button>
        )}
      </div>
      {(duplicate !== null || stale) && (
        <MessageBar intent="warning" layout="multiline">
          <MessageBarBody>
            {duplicate !== null && (
              <p>
                {t(
                  `Die Nummer „${after.code}“ gehört schon zu „${duplicate}“. Beide Stufen bleiben getrennt.`,
                  `Number “${after.code}” is already assigned to “${duplicate}”. Both specimens will remain separate.`,
                )}
              </p>
            )}
            {stale && (
              <p>
                {custom.length > 0
                  ? t(
                      "Die Stufe oder ein eigener Wert wurde inzwischen geändert. Bitte deinen Assistenten um einen neuen Vorschlag.",
                      "The specimen or a custom field value has changed. Ask your assistant for a new suggestion.",
                    )
                  : t(
                      "Die Stufe wurde inzwischen geändert. Prüfe, ob der Vorschlag noch passt.",
                      "The specimen has changed since this suggestion was made. Check that it still fits.",
                    )}
              </p>
            )}
          </MessageBarBody>
        </MessageBar>
      )}
      {fields.length > 0 && <Comparison entry={entry} fields={fields} />}
      {custom.length > 0 && (
        <>
          <h3>{t("Eigene Felder", "Custom fields")}</h3>
          <ComparisonTable rows={custom} highlight />
        </>
      )}
      {id !== null && !fields.length && !financial.length && !custom.length && (
        <p>
          {t(
            "Die Angaben stimmen bereits überein.",
            "The details already match.",
          )}
        </p>
      )}
      {financial.length > 0 && (
        <details className="reviewPrivate">
          <summary>
            <LockClosed16Regular />
            {t("Erwerb und Wert", "Acquisition and value")}
            <ChevronRight16Regular />
          </summary>
          <Comparison entry={entry} fields={financial} />
        </details>
      )}
      {(newMineral || newPlace) && (
        <p className="reviewNote">
          <Info16Regular />
          {newMineral && newPlace
            ? t(
                "Mineral und Fundort sind neu in deiner Sammlung.",
                "Both the mineral and locality are new to your collection.",
              )
            : newMineral
              ? t(
                  "Dieses Mineral ist neu in deiner Sammlung.",
                  "This mineral is new to your collection.",
                )
              : t(
                  "Dieser Fundort ist neu in deiner Sammlung.",
                  "This locality is new to your collection.",
                )}
        </p>
      )}
    </>
  );
}
