import {
  lazy,
  Suspense,
  useEffect,
  useMemo,
  useState,
  type SyntheticEvent,
} from "react";
import {
  Button,
  Field,
  Input,
  RadioGroup,
  Radio,
  Select,
  Textarea,
  Badge,
  MessageBar,
  MessageBarBody,
} from "@fluentui/react-components";
import {
  Add20Regular,
  ImageAdd20Regular,
  Edit20Regular,
  Delete20Regular,
  ChevronLeft20Regular,
  ChevronRight20Regular,
  Location20Regular,
  Tag20Regular,
  Dismiss16Regular,
  Warning16Regular,
} from "@fluentui/react-icons";
import {
  number,
  pickPhotos,
  request,
  safeName,
  useQuery,
  type CustomField,
  type CustomValues,
  type Detail,
  type Fields,
  type Meta,
  type Notice,
  type Place,
  type Prefs,
} from "./api";
import { Acquisition, Confirm, Crumb, Facts } from "./shared";
import { language, t } from "./i18n.ts";
import { AtlasLink, PlaceAtlas } from "./Atlas";
import { mineralAtlasUrl } from "./minerals";
import {
  labelInput,
  labelValue,
  SpecimenLabelFields,
  sizeText,
} from "./labels/SpecimenLabelFields";
import { SpecimenPhotos } from "./SpecimenPhotos";
import { PlaceResults } from "./PlaceResults";
import { coordinateLabel } from "./coordinates";
import { SuggestedInput } from "./SuggestionField";
import { measurementWarning, priceCents, priceInput } from "./measurements";
import {
  acquisitionKind,
  acquisitionKinds,
  conditions,
  customKey,
  searchFieldLabel,
  type Search,
} from "./search";
import { createHighlights } from "./Highlight";
import {
  customInputValue,
  customValueError,
  formatCustomValue,
} from "./customFields";
import type { Country } from "./countries";
import "./reference.css";
import "./firstSpecimen.css";
import "./specimenCustomFields.css";

const MineralFacts = lazy(() => import("./MineralFacts"));

// Die Werte und unbekannte Spalten aus der Originaldatei unverändert anzeigen.
const importLabels = new Map([
  ["A_Code", "A-code"],
  ["Fundort", "Locality"],
  ["Ausbildung", "Habit"],
  ["Paragenese", "Associated minerals"],
  ["Funddatum", "Date found"],
  ["Kaufdatum", "Purchase date"],
  ["Tauschdatum", "Trade date"],
  ["Kauf_Tauschpreis", "Purchase or trade price"],
  ["Wert_DM", "Value in DM"],
  ["Fotolink1", "Photo link 1"],
  ["Fotolink2", "Photo link 2"],
]);
function originalFields(original: Record<string, string>) {
  // Frei gewählte Überschriften bleiben auch auf Englisch eindeutig.
  if (
    language() === "de" ||
    !Array.from(importLabels.keys()).every((key) =>
      Object.hasOwn(original, key),
    )
  )
    return original;
  return Object.fromEntries(
    Object.entries(original).map(([key, value]) => [
      importLabels.get(key) ?? key,
      value,
    ]),
  );
}

type DetailProps = {
  data: Detail;
  meta: Meta;
  search: Search;
  parent: string;
  place?: Place;
  prefs: Prefs;
  setFactFields: (fields: Prefs["factFields"]) => void;
  back: () => void;
  position: number;
  total: number;
  step: (direction: -1 | 1) => void;
  moveToTrash: () => void;
  labels: () => void;
  edit: () => void;
  map: () => void;
  countryTotal?: Country;
  related: (target: Place | string) => void;
  notify: Notice;
  refresh: () => void;
};
export function Specimen({
  data,
  meta,
  search,
  parent,
  back,
  place,
  prefs,
  setFactFields,
  position,
  total,
  step,
  moveToTrash,
  labels,
  edit,
  map,
  countryTotal,
  related,
  notify,
  refresh,
}: DetailProps) {
  const [deleting, setDeleting] = useState(false);
  const { fields: f, original } = data;
  const filled = meta.customFields.filter(({ id }) => data.customValues[id]);
  const title = f.mineral || t("Ohne Namen", "Unnamed");
  const identifier = title + (f.code ? ` (${f.code})` : "");
  const highlights = useMemo(
    () => createHighlights(conditions(search)),
    [search],
  );
  const mineral = highlights.field("mineral", f.mineral) || title;
  const atlasUrl = prefs.atlas && mineralAtlasUrl(f.mineral);
  const code = highlights.field("code", f.code);
  const site = highlights.field("place", f.place, data.placeId);
  const country = highlights.field("country", data.country);
  const lastComma = f.place.lastIndexOf(",");
  const includesCountry =
    !!data.country && f.place.slice(lastComma + 1).trim() === data.country;
  const locality =
    includesCountry && lastComma > 0
      ? highlights.field(
          "place",
          f.place.slice(0, lastComma).trimEnd(),
          data.placeId,
        )
      : site;
  return (
    <section className="sheet">
      <div className="detailNav">
        <Crumb parent={parent} title={title} back={back} />
        {position >= 0 && (
          <div className="tools">
            <Button
              icon={<ChevronLeft20Regular />}
              disabled={position === 0}
              title={t("Vorherige Stufe (←)", "Previous specimen (←)")}
              aria-label={t("Vorherige Stufe", "Previous specimen")}
              aria-keyshortcuts="ArrowLeft ArrowUp"
              onClick={() => step(-1)}
            />
            <span aria-live="polite">
              {number(position + 1)} {t("von", "of")} {number(total)}
            </span>
            <Button
              icon={<ChevronRight20Regular />}
              disabled={position === total - 1}
              title={t("Nächste Stufe (→)", "Next specimen (→)")}
              aria-label={t("Nächste Stufe", "Next specimen")}
              aria-keyshortcuts="ArrowRight ArrowDown"
              onClick={() => step(1)}
            />
          </div>
        )}
      </div>
      <div className="title">
        <h1>{mineral}</h1>
        {f.code && (
          <Badge
            appearance="tint"
            color="informative"
            size="large"
            shape="rounded"
          >
            {code}
          </Badge>
        )}
      </div>
      <div className="sub">
        {site}
        {site && country && !includesCountry && " · "}
        {!includesCountry && country}
      </div>
      <div className="tools detailActions">
        <Button icon={<Edit20Regular />} onClick={edit}>
          {t("Bearbeiten", "Edit")}
        </Button>
        {prefs.labelsEnabled && (
          <Button appearance="subtle" icon={<Tag20Regular />} onClick={labels}>
            {t("Zur Etikettenliste", "Add to label list")}
          </Button>
        )}
        {prefs.mapEnabled && place && (
          <Button
            appearance="subtle"
            icon={<Location20Regular />}
            onClick={map}
          >
            {place.lat === null
              ? t("Fundort verorten", "Locate on map")
              : t("Auf Karte zeigen", "Show on map")}
          </Button>
        )}
        <Acquisition
          fields={f}
          highlights={highlights}
          convert={prefs.convert}
        />
        <Button
          appearance="subtle"
          className="delete"
          icon={<Delete20Regular />}
          onClick={() => setDeleting(true)}
        >
          {t("Löschen", "Delete")}
        </Button>
      </div>
      <div className="columns details">
        <SpecimenPhotos
          data={data}
          title={title}
          notify={notify}
          refresh={refresh}
        />
        <div className="stack">
          <article>
            <div className="detailHeading">
              <h2>{t("Beschreibung", "Description")}</h2>
              {atlasUrl && (
                <AtlasLink url={atlasUrl} subject={f.mineral} notify={notify} />
              )}
            </div>
            <Facts
              entries={{
                Mineral: mineral,
                [searchFieldLabel("companions")]:
                  highlights.field("companions", f.companions) || "—",
                [searchFieldLabel("form")]:
                  highlights.field("form", f.form) || "—",
                [t("Nummer", "Number")]: code,
                [t("Dosengröße", "Box size")]:
                  prefs.labelsEnabled &&
                  data.label?.size &&
                  sizeText(data.label.size),
                [t("Vorbesitz", "Previous owner")]:
                  prefs.labelsEnabled && data.label?.provenance,
              }}
            />
          </article>
          {filled.length > 0 && (
            <article className="specimenCustomFacts">
              <h2>{t("Eigene Felder", "Custom fields")}</h2>
              <dl>
                {filled.map((field) => (
                  <div
                    key={field.id}
                    className={
                      field.kind === "multiline" ? "customLongText" : undefined
                    }
                  >
                    <dt>{field.name}</dt>
                    <dd>
                      {highlights.field(
                        customKey(field),
                        formatCustomValue(field, data.customValues[field.id]),
                      )}
                    </dd>
                  </div>
                ))}
              </dl>
            </article>
          )}
          {prefs.mineralFacts && (
            <Suspense fallback={null}>
              <MineralFacts
                name={f.mineral}
                meta={meta}
                refresh={refresh}
                notify={notify}
                fields={prefs.factFields}
                setFields={setFactFields}
              />
            </Suspense>
          )}
          <article>
            <div className="detailHeading">
              <h2>{searchFieldLabel("place")}</h2>
              {prefs.atlas && place && (
                <PlaceAtlas place={place} notify={notify} />
              )}
            </div>
            <Facts
              entries={{
                [t("Fundstelle", "Site")]:
                  locality || t("Unbekannt", "Unknown"),
                [searchFieldLabel("country")]:
                  includesCountry && lastComma < 0 ? undefined : country,
                [t("Koordinaten", "Coordinates")]:
                  place?.lat != null && place.lon != null
                    ? coordinateLabel(place.lat, place.lon)
                    : undefined,
              }}
            />
            {place && (place.count > 1 || (countryTotal?.count ?? 0) > 1) && (
              <div className="placeResults">
                <PlaceResults
                  place={place.count > 1 ? place : undefined}
                  country={countryTotal}
                  related={related}
                />
              </div>
            )}
          </article>
          {original && (
            <article>
              <details>
                <summary>
                  {t("Originaldaten des Imports", "Original import data")}
                </summary>
                <Facts entries={originalFields(original)} />
              </details>
            </article>
          )}
        </div>
      </div>
      {deleting && (
        <Confirm
          title={t("Stufe löschen?", "Delete specimen?")}
          text={t(
            `Möchtest du „${identifier}“ wirklich in den Papierkorb verschieben? Nach drei Monaten wird die Stufe endgültig gelöscht. Deine Fotodateien bleiben erhalten.`,
            `Move “${identifier}” to Trash? The specimen will be permanently deleted after three months. Your photo files will be kept.`,
          )}
          action={t("In den Papierkorb", "Move to Trash")}
          cancel={() => setDeleting(false)}
          accept={moveToTrash}
        />
      )}
    </section>
  );
}

function Caution({ children }: { children: string }) {
  return (
    <output className="caution">
      <Warning16Regular />
      {children}
    </output>
  );
}

const empty: Fields = {
  code: "",
  mineral: "",
  place: "",
  form: "",
  companions: "",
  kind: "Eigenfund",
  source: "",
  year: String(new Date().getFullYear()),
  price: "",
  cents: null,
  currency: "EUR",
};
const firstEntry: Fields = { ...empty, kind: "", year: "" };

function revealFields({ currentTarget }: SyntheticEvent<HTMLDetailsElement>) {
  if (currentTarget.open) currentTarget.scrollIntoView({ block: "nearest" });
}

function focusCustomField(id: string) {
  const input = document.getElementById("specimen-custom-" + id);
  input?.focus({ preventScroll: true });
  input?.scrollIntoView({ block: "center" });
}

// Das native Datumsfeld meldet für leere und für teilweise ausgefüllte
// Angaben jeweils "". Beim Löschen des letzten Teils fehlt das input-Ereignis.
function dateValidity({ currentTarget }: SyntheticEvent<HTMLInputElement>) {
  currentTarget.setCustomValidity(
    currentTarget.validity.badInput
      ? t(
          "Bitte das Datum vollständig eingeben oder ganz leeren.",
          "Enter a complete date or clear it entirely.",
        )
      : "",
  );
}
const dateProps = {
  type: "date",
  min: "0001-01-01",
  max: "9999-12-31",
  onKeyUp: dateValidity,
  onInput: dateValidity,
  onBlur: dateValidity,
  onInvalid: dateValidity,
} as const;

function CustomInputs({
  fields,
  original,
  edits,
  change,
}: {
  fields: CustomField[];
  original?: CustomValues;
  edits: CustomValues;
  change: (id: number, value: string) => void;
}) {
  return (
    <div className="specimenCustomInputs">
      <div className="detailHeading">
        <h2>{t("Eigene Felder", "Custom fields")}</h2>
        {fields.length > 10 && (
          <Select
            aria-label={t("Zum Feld springen", "Jump to field")}
            value=""
            onChange={(_, d) => focusCustomField(d.value)}
          >
            <option value="">
              {t("Zum Feld springen …", "Jump to field…")}
            </option>
            {fields.map(({ id, name }) => (
              <option key={id} value={id}>
                {name}
              </option>
            ))}
          </Select>
        )}
      </div>
      <div
        className="customInputGrid"
        onFocus={(event) => event.target.scrollIntoView({ block: "nearest" })}
      >
        {fields.map((field) => {
          const { id, name, kind, unit } = field;
          const value = edits[id] ?? customInputValue(field, original?.[id]);
          const controlId = "specimen-custom-" + id;
          return (
            <Field
              key={id}
              className={kind === "multiline" ? "customMultiline" : undefined}
              label={{
                htmlFor: controlId,
                children: unit ? `${name} (${unit})` : name,
              }}
              validationMessage={customValueError(field, value)}
            >
              {kind === "multiline" ? (
                <Textarea
                  id={controlId}
                  resize="vertical"
                  rows={3}
                  value={value}
                  onChange={(_, d) => change(id, d.value)}
                />
              ) : (
                <Input
                  id={controlId}
                  {...(kind === "date" && dateProps)}
                  inputMode={kind === "number" ? "decimal" : undefined}
                  value={value}
                  onChange={(_, d) => change(id, d.value)}
                />
              )}
            </Field>
          );
        })}
      </div>
    </div>
  );
}

type Props = {
  data?: Detail;
  meta: Meta;
  back: () => void;
  saved: (id: number, queued: boolean) => void;
  labelsEnabled: boolean;
  dirty: () => void;
};
export function Editor({
  data,
  meta,
  back,
  saved,
  dirty,
  labelsEnabled,
}: Props) {
  const [label, setLabel] = useState(() => labelInput(data?.label));
  const labelData = labelsEnabled ? labelValue(label) : undefined;
  const labelFields = labelsEnabled && (
    <details className="specimenLabel" onToggle={revealFields}>
      <summary>
        {t("Etikett", "Label")}
        {labelData === undefined && (
          <Caution>{t("Maße prüfen", "Check dimensions")}</Caution>
        )}
      </summary>
      <div className="form">
        <SpecimenLabelFields
          isNew={!data}
          value={label}
          change={(next) => {
            setLabel(next);
            dirty();
          }}
        />
      </div>
    </details>
  );
  const first = !data && meta.count === 0;
  const defaults = first ? firstEntry : empty;
  const [f, set] = useState(data?.fields ?? defaults);
  // Nur geänderte Felder übermitteln. Eine leere Eingabe entfernt ihren Wert.
  const [customValues, setCustomValues] = useState<CustomValues>({});
  const invalidCustom = meta.customFields.find((field) =>
    customValueError(field, customValues[field.id] ?? ""),
  );
  const customInputs = meta.customFields.length > 0 && (
    <CustomInputs
      fields={meta.customFields}
      original={data?.customValues}
      edits={customValues}
      change={(id, value) => {
        setCustomValues((prev) => ({ ...prev, [id]: value }));
        dirty();
      }}
    />
  );
  const [editedPrice, setPrice] = useState<string>();
  const price = editedPrice ?? priceInput(f.cents);
  const [paths, attach] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [measured, setMeasured] = useState(f.form);
  useEffect(() => {
    const timer = setTimeout(() => setMeasured(f.form), 350);
    return () => clearTimeout(timer);
  }, [f.form]);
  const sizeHint = measured === f.form && measurementWarning(measured);
  const changed =
    !data || data.fields.code.toLowerCase() !== f.code.trim().toLowerCase();
  const check = useQuery<string | null>(
    "duplicate",
    f.code.trim() ? { code: f.code.trim(), id: data?.id } : null,
    0,
    160,
  );
  const duplicate = check.data;
  const needsConfirmation = changed && !!duplicate;
  const checking = !!f.code.trim() && duplicate === undefined;
  const minerals = useMemo(() => new Map(meta.minerals), [meta]);
  const places = useMemo(
    () => new Map(meta.places.map((p) => [p.name, p.count])),
    [meta],
  );
  const field = (k: keyof Fields) => (val: string) => {
    set((v) => ({ ...v, [k]: val }));
    dirty();
  };
  const suggest = {
    fields: f,
    first,
    defaults: data ? undefined : defaults,
    original: data,
  };
  const title = data
    ? t("Stufe bearbeiten", "Edit specimen")
    : first
      ? t("Deine erste Stufe", "Your first specimen")
      : t("Neue Stufe", "New specimen");
  const cents = priceCents(price);
  const invalid = cents === undefined;
  const invalidYear = f.year !== "" && !/^\d{4}$/.test(f.year);
  const future = !invalidYear && Number(f.year) > Number(empty.year);
  const highValue =
    cents != null &&
    meta.valueLimit != null &&
    cents > meta.valueLimit * (f.currency === "DM" ? 1.95583 : 1);
  const blocked =
    saving ||
    checking ||
    !f.mineral.trim() ||
    invalid ||
    invalidYear ||
    !!invalidCustom ||
    (labelsEnabled && !labelData);
  async function save(confirmed: boolean) {
    if (blocked) return;
    setSaving(true);
    setError("");
    try {
      const id = await request<number>("save", {
        id: data?.id,
        fields: { ...f, cents },
        customValues,
        label: labelData,
        confirmed,
        paths,
      });
      saved(id, !!labelData?.enqueue);
    } catch (e) {
      setError(String(e));
      setSaving(false);
    }
  }
  async function choose() {
    try {
      const files = await pickPhotos();
      if (files.length) {
        attach([...new Set([...paths, ...files])]);
        dirty();
      }
    } catch (e) {
      setError(String(e));
    }
  }
  const mineralField = (
    <SuggestedInput
      {...suggest}
      field="mineral"
      label="Mineral"
      known={minerals}
      change={field("mineral")}
    />
  );
  const numberField = (
    <Field
      label={
        first
          ? t("Nummer (optional)", "Number (optional)")
          : t("Nummer (A-Code)", "Number (A-code)")
      }
      hint={
        duplicate ? (
          <Caution>
            {t(
              `Bereits für „${duplicate}“ vergeben. Beide Stufen bleiben getrennt.`,
              `Already assigned to “${duplicate}”. Both specimens will remain separate.`,
            )}
          </Caution>
        ) : undefined
      }
    >
      <Input
        // oxlint-disable-next-line jsx-a11y/no-autofocus -- The user explicitly opens the editor to enter a specimen number.
        autoFocus={!first}
        value={f.code}
        onChange={(_, d) => field("code")(d.value)}
      />
    </Field>
  );
  const placeField = (
    <SuggestedInput
      {...suggest}
      field="place"
      label={searchFieldLabel("place")}
      known={places}
      change={field("place")}
    />
  );
  const description = (
    <>
      <Field
        label={searchFieldLabel("form")}
        hint={sizeHint ? <Caution>{sizeHint}</Caution> : undefined}
      >
        <Textarea
          resize="vertical"
          rows={2}
          placeholder={t(
            "z. B. Zwilling, 51 mm × 22 mm",
            "e.g. twinned crystal, 51 mm × 22 mm",
          )}
          value={f.form}
          onChange={(_, d) => field("form")(d.value)}
        />
      </Field>
      <SuggestedInput
        {...suggest}
        label={searchFieldLabel("companions")}
        field="companions"
        change={field("companions")}
      />
    </>
  );
  const acquisition = (
    <>
      <Field label={t("Art", "Type")}>
        <RadioGroup
          layout="horizontal"
          value={f.kind}
          onChange={(_, d) => field("kind")(d.value)}
        >
          {[...acquisitionKinds, ""].map((k) => (
            <Radio
              key={k}
              value={k}
              label={acquisitionKind(k) || t("Unbekannt", "Unknown")}
            />
          ))}
        </RadioGroup>
      </Field>
      <Field
        label={t("Jahr", "Year")}
        hint={
          future ? (
            <Caution>
              {t(
                "Das Jahr liegt in der Zukunft.",
                "This year is in the future.",
              )}
            </Caution>
          ) : undefined
        }
        validationMessage={
          invalidYear
            ? t("Bitte vier Ziffern eingeben.", "Enter a four-digit year.")
            : undefined
        }
      >
        <Input
          value={f.year}
          inputMode="numeric"
          onChange={(_, d) => field("year")(d.value)}
        />
      </Field>
      {(f.kind === "Kauf" || f.kind === "Tausch" || f.source || f.price) && (
        <>
          <SuggestedInput
            {...suggest}
            label={t("Quelle", "Source")}
            field="source"
            change={field("source")}
          />
          <Field
            label={t(
              "Kauf- oder Tauschpreis mit Währung",
              "Purchase or trade price with currency",
            )}
          >
            <Input
              value={f.price}
              onChange={(_, d) => field("price")(d.value)}
            />
          </Field>
        </>
      )}
      <Field
        label={
          f.currency === "DM"
            ? t("Wert in D-Mark", "Value in Deutsche marks")
            : t("Wert in Euro", "Value in euros")
        }
        validationMessage={
          invalid
            ? t(
                "Bitte einen Betrag mit höchstens zwei Nachkommastellen eingeben.",
                "Enter an amount with up to two decimal places.",
              )
            : undefined
        }
        hint={
          highValue ? (
            <Caution>
              {t(
                "Ungewöhnlich hoher Wert für diese Sammlung. Stimmt das Komma?",
                "This value is unusually high for your collection. Check the decimal point.",
              )}
            </Caution>
          ) : f.currency === "DM" ? (
            t(
              "Alte Werte bleiben in D-Mark.",
              "Existing values stay in Deutsche marks.",
            )
          ) : undefined
        }
      >
        <Input
          inputMode="decimal"
          value={price}
          onChange={(_, d) => {
            setPrice(d.value);
            dirty();
          }}
        />
      </Field>
    </>
  );
  const addPhotos = (
    <Button
      type="button"
      icon={first ? <ImageAdd20Regular /> : <Add20Regular />}
      onClick={choose}
    >
      {first
        ? t("Fotos hinzufügen", "Add photos")
        : t("Fotos hinzufügen …", "Add photos …")}
    </Button>
  );
  const photoFiles = paths.map((path) => (
    <div className="file" key={path}>
      <span title={path}>{safeName(path)}</span>
      <Button
        type="button"
        aria-label={t(
          `${safeName(path) || path} aus der Auswahl entfernen`,
          `Remove ${safeName(path) || path} from selection`,
        )}
        appearance="subtle"
        size="small"
        icon={<Dismiss16Regular />}
        onClick={() => attach(paths.filter((p) => p !== path))}
      />
    </div>
  ));
  return (
    <section className={first ? "sheet firstSpecimen" : "sheet"}>
      {!first && (
        <Crumb
          parent={data ? data.fields.mineral : t("Sammlung", "Collection")}
          title={title}
          back={back}
        />
      )}
      <h1>{title}</h1>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (!needsConfirmation) void save(false);
        }}
      >
        {first ? (
          <div className="firstFields form">
            {mineralField}
            <div className="firstLocation">
              {numberField}
              {placeField}
            </div>
            <div>
              <div className="firstPhotos">
                {addPhotos}
                <span>
                  {t(
                    "Die Bilder bleiben in ihrem Ordner und behalten ihre Dateinamen.",
                    "Photos keep their original names and stay in their folder.",
                  )}
                </span>
              </div>
              {photoFiles}
            </div>
            <div className="firstDetails">
              <details onToggle={revealFields}>
                <summary>
                  {t(
                    "Ausprägung und Paragenese",
                    "Habit and associated minerals",
                  )}
                </summary>
                <div className="form">{description}</div>
              </details>
              <details onToggle={revealFields}>
                <summary>
                  {t("Erwerb und Wert", "Acquisition and value")}
                  {(invalid || invalidYear) && (
                    <Caution>
                      {invalidYear
                        ? t("Jahr prüfen", "Check the year")
                        : t("Wert prüfen", "Check the value")}
                    </Caution>
                  )}
                </summary>
                <div className="form">{acquisition}</div>
              </details>
              {labelFields}
            </div>
            {customInputs}
          </div>
        ) : (
          <div className="columns">
            <article className="form">
              <h2>{t("Stufe", "Specimen")}</h2>
              {numberField}
              {mineralField}
              {placeField}
              {description}
              {labelFields}
            </article>
            <div className="stack">
              <article className="form">
                <h2>{t("Erwerb", "Acquisition")}</h2>
                {acquisition}
              </article>
              <article>
                <h2>{t("Fotos", "Photos")}</h2>
                <p>
                  {t(
                    "Die Originale bleiben im bisherigen Ordner.",
                    "The original files stay in their current folder.",
                  )}
                </p>
                {addPhotos}
                {photoFiles}
              </article>
            </div>
          </div>
        )}
        {!first && customInputs && (
          <article className="form customInputsCard">{customInputs}</article>
        )}
        {(error || check.error) && (
          <MessageBar intent="error">
            <MessageBarBody>{error || check.error}</MessageBarBody>
          </MessageBar>
        )}
        <div className="tools buttons">
          <Button
            type={needsConfirmation ? "button" : "submit"}
            appearance="primary"
            disabled={blocked}
            onClick={
              needsConfirmation
                ? (event) => {
                    // Auch „Trotzdem speichern“ muss unvollständige Datumsangaben abweisen.
                    if (event.currentTarget.form?.reportValidity())
                      void save(true);
                  }
                : undefined
            }
          >
            {needsConfirmation
              ? t("Trotzdem speichern", "Save anyway")
              : t("Speichern", "Save")}
          </Button>
          <Button type="button" disabled={saving} onClick={back}>
            {t("Abbrechen", "Cancel")}
          </Button>
          {invalidCustom && (
            <Button
              type="button"
              appearance="subtle"
              icon={<Warning16Regular />}
              onClick={() => focusCustomField(String(invalidCustom.id))}
            >
              {t(
                `„${invalidCustom.name}“ prüfen`,
                `Check “${invalidCustom.name}”`,
              )}
            </Button>
          )}
        </div>
      </form>
    </section>
  );
}
