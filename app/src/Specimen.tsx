import { useEffect, useMemo, useState } from "react";
import {
  Button,
  Field,
  Input,
  RadioGroup,
  Radio,
  Textarea,
  Badge,
  Link,
  MessageBar,
  MessageBarBody,
} from "@fluentui/react-components";
import {
  Add20Regular,
  Edit20Regular,
  Delete20Regular,
  ChevronLeft20Regular,
  ChevronRight20Regular,
  Location20Regular,
  ImageRegular,
  Star16Filled,
  EyeOff16Regular,
  Dismiss16Regular,
  LinkDismiss20Regular,
  Warning16Regular,
} from "@fluentui/react-icons";
import {
  number,
  pickPhotos,
  request,
  safeName,
  useQuery,
  type Detail,
  type Fields,
  type Meta,
  type Notice,
  type Place,
} from "./api";
import { Acquisition, Confirm, Crumb, Facts, Photo } from "./shared";
import { PhotoActions, PhotoViewer } from "./PhotoTools";
import { SuggestedInput } from "./SuggestionField";
import { measurementWarning } from "./measurements";
import { conditions, type Search } from "./search";
import { createHighlights } from "./Highlight";
import type { Country } from "./countries";

type DetailProps = {
  data: Detail;
  search: Search;
  parent: string;
  place?: Place;
  convert: boolean;
  back: () => void;
  position: number;
  total: number;
  step: (direction: -1 | 1) => void;
  moveToTrash: () => void;
  edit: () => void;
  map: () => void;
  countryTotal?: Country;
  related: (target: Place | string) => void;
  notify: Notice;
  refresh: () => void;
};
export function Specimen({
  data,
  search,
  parent,
  back,
  place,
  convert,
  position,
  total,
  step,
  moveToTrash,
  edit,
  map,
  countryTotal,
  related,
  notify,
  refresh,
}: DetailProps) {
  const [selected, select] = useState(0);
  const [zoom, setZoom] = useState(false);
  const [remove, setRemove] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const { fields: f, photos, original, id } = data;
  const active = photos[selected] ?? photos[0];
  const title = f.mineral || "Ohne Namen";
  const highlights = useMemo(
    () => createHighlights(conditions(search)),
    [search],
  );
  const mineral = highlights.field("mineral", f.mineral) || title;
  const code = highlights.field("code", f.code);
  const site = highlights.field("place", f.place, data.placeId);
  const country = highlights.field("country", data.country);
  async function add() {
    try {
      const paths = await pickPhotos();
      if (!paths.length) return;
      await request("save", { id, fields: f, paths, confirmed: false });
      select(photos.length);
      refresh();
    } catch (e) {
      notify(String(e), true);
    }
  }
  async function unlink() {
    setRemove(false);
    try {
      await request("unlink", { id: active.id });
      select(0);
      refresh();
    } catch (e) {
      notify(String(e), true);
    }
  }
  return (
    <section className="sheet">
      <div className="detailNav">
        <Crumb parent={parent} title={title} back={back} />
        {position >= 0 && (
          <div className="tools">
            <Button
              icon={<ChevronLeft20Regular />}
              disabled={position === 0}
              title="Vorherige Stufe (←)"
              aria-label="Vorherige Stufe"
              aria-keyshortcuts="ArrowLeft ArrowUp"
              onClick={() => step(-1)}
            />
            <span aria-live="polite">
              {number(position + 1)} von {number(total)}
            </span>
            <Button
              icon={<ChevronRight20Regular />}
              disabled={position === total - 1}
              title="Nächste Stufe (→)"
              aria-label="Nächste Stufe"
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
        {site && country && " · "}
        {country}
      </div>
      <div className="tools detailActions">
        <Button icon={<Edit20Regular />} onClick={edit}>
          Bearbeiten
        </Button>
        {place && (
          <Button
            appearance="subtle"
            icon={<Location20Regular />}
            onClick={map}
          >
            {place.lat === null ? "Fundort verorten" : "Auf Karte zeigen"}
          </Button>
        )}
        <Acquisition fields={f} highlights={highlights} convert={convert} />
        <Button
          appearance="subtle"
          className="delete"
          icon={<Delete20Regular />}
          onClick={() => setDeleting(true)}
        >
          Löschen
        </Button>
      </div>
      <div className="columns details">
        <div>
          <div className="hero">
            {active ? (
              <button
                className="plain enlarge"
                aria-label="Foto vergrößern"
                title="Foto vergrößern"
                onClick={() => setZoom(true)}
              >
                <Photo key={active.id} id={active.id} alt={title} />
              </button>
            ) : (
              <div className="empty">
                <ImageRegular />
                <h2>Kein Foto sichtbar</h2>
                {data.reference && (
                  <p>
                    Zu dieser Stufe gibt es einen Fotoverweis aus der Tabelle.
                  </p>
                )}
              </div>
            )}
          </div>
          <div className="tools thumbs">
            {photos.map((p, i) => (
              <button
                key={p.id}
                title={p.path}
                className={
                  "plain thumb" + (p.id === active.id ? " active" : "")
                }
                aria-pressed={p.id === active.id}
                onClick={() => {
                  select(i);
                  setZoom(true);
                }}
              >
                <Photo id={p.id} thumb alt={safeName(p.path) ?? title} />
                {(p.favorite || p.hidden) && (
                  <span className="photoMarks">
                    {p.favorite && (
                      <Star16Filled className="starred" aria-label="Favorit" />
                    )}
                    {p.hidden && <EyeOff16Regular aria-label="Ausgeblendet" />}
                  </span>
                )}
              </button>
            ))}
          </div>
          <div className="tools photoBar">
            {active && (
              <PhotoActions
                key={active.id}
                photo={active}
                refresh={refresh}
                notify={notify}
              />
            )}
            <Button icon={<Add20Regular />} onClick={add}>
              Foto hinzufügen
            </Button>
            {active && (
              <Button
                appearance="subtle"
                title="Verknüpfung entfernen"
                aria-label="Verknüpfung entfernen"
                icon={<LinkDismiss20Regular />}
                onClick={() => setRemove(true)}
              />
            )}
          </div>
          {active && <small className="path">{active.path}</small>}
        </div>
        <div className="stack">
          <article>
            <h2>Beschreibung</h2>
            <Facts
              entries={{
                Mineral: mineral,
                Paragenese: highlights.field("companions", f.companions) || "—",
                Ausprägung: highlights.field("form", f.form) || "—",
                Nummer: code,
              }}
            />
          </article>
          <article>
            <h2>Fundort</h2>
            <Facts
              entries={{
                Fundstelle: site || "Unbekannt",
                Land: country,
                Koordinaten:
                  place?.lat != null
                    ? place.lat.toFixed(5) + ", " + place.lon?.toFixed(5)
                    : undefined,
              }}
            />
            <div className="relatedLinks">
              {place && place.count > 1 && (
                <Link onClick={() => related(place)}>
                  Alle {number(place.count)} Stufen dieser Fundstelle
                </Link>
              )}
              {countryTotal && (
                <Link onClick={() => related(countryTotal.name)}>
                  {countryTotal.name} · {number(countryTotal.count)}{" "}
                  {countryTotal.count === 1 ? "Stufe" : "Stufen"} anzeigen
                </Link>
              )}
            </div>
          </article>
          {original && (
            <article>
              <details>
                <summary>Originaldaten des Imports</summary>
                <Facts entries={original} />
              </details>
            </article>
          )}
        </div>
      </div>
      {zoom && active && (
        <PhotoViewer
          photos={photos}
          initialId={active.id}
          title={title}
          close={(index) => {
            select(index);
            setZoom(false);
          }}
        />
      )}
      {deleting && (
        <Confirm
          title="Stufe löschen?"
          text={`Möchtest du „${title}${f.code ? " (" + f.code + ")" : ""}“ wirklich in den Papierkorb verschieben? Nach drei Monaten wird die Stufe endgültig gelöscht. Deine Fotodateien bleiben erhalten.`}
          action="In den Papierkorb"
          cancel={() => setDeleting(false)}
          accept={moveToTrash}
        />
      )}
      {remove && (
        <Confirm
          title="Verknüpfung entfernen?"
          text="Das Foto bleibt auf dem Rechner erhalten."
          action="Verknüpfung entfernen"
          cancel={() => setRemove(false)}
          accept={unlink}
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
type Props = {
  data?: Detail;
  meta: Meta;
  back: () => void;
  saved: (id: number) => void;
  dirty: () => void;
};
export function Editor({ data, meta, back, saved, dirty }: Props) {
  const [f, set] = useState(data?.fields ?? empty);
  const [price, setPrice] = useState(
    f.cents === null ? "" : (f.cents / 100).toFixed(2).replace(".", ","),
  );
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
    defaults: data ? undefined : empty,
    original: data,
  };
  const title = data ? "Stufe bearbeiten" : "Neue Stufe";
  const value = price.trim().replace(",", ".");
  const invalid = !!value && !/^\d{1,12}(\.\d{1,2})?$/.test(value);
  const invalidYear = f.year !== "" && !/^\d{4}$/.test(f.year);
  const future = !invalidYear && Number(f.year) > Number(empty.year);
  const cents = value && !invalid ? Math.round(Number(value) * 100) : null;
  const highValue =
    cents !== null &&
    meta.valueLimit != null &&
    cents > meta.valueLimit * (f.currency === "DM" ? 1.95583 : 1);
  const blocked =
    saving || checking || !f.mineral.trim() || invalid || invalidYear;
  async function save(confirmed: boolean) {
    if (blocked) return;
    setSaving(true);
    setError("");
    try {
      const id = await request<number>("save", {
        id: data?.id,
        fields: { ...f, cents },
        confirmed,
        paths,
      });
      saved(id);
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
  return (
    <section className="sheet">
      <Crumb
        parent={data ? data.fields.mineral : "Sammlung"}
        title={title}
        back={back}
      />
      <h1>{title}</h1>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (!needsConfirmation) void save(false);
        }}
      >
        <div className="columns">
          <article className="form">
            <h2>Stufe</h2>
            <Field
              label="Nummer (A-Code)"
              hint={
                duplicate ? (
                  <Caution>{`Bereits für „${duplicate}“ vergeben. Beide Stufen bleiben getrennt.`}</Caution>
                ) : undefined
              }
            >
              <Input
                // oxlint-disable-next-line jsx-a11y/no-autofocus -- The user explicitly opens the editor to enter a specimen number.
                autoFocus
                value={f.code}
                onChange={(_, d) => field("code")(d.value)}
              />
            </Field>
            <SuggestedInput
              {...suggest}
              field="mineral"
              label="Mineral"
              known={minerals}
              change={field("mineral")}
            />
            <SuggestedInput
              {...suggest}
              field="place"
              label="Fundort"
              known={places}
              change={field("place")}
            />
            <Field
              label="Ausprägung"
              hint={sizeHint ? <Caution>{sizeHint}</Caution> : undefined}
            >
              <Textarea
                resize="vertical"
                rows={2}
                placeholder="z. B. Zwilling, 51 mm × 22 mm"
                value={f.form}
                onChange={(_, d) => field("form")(d.value)}
              />
            </Field>
            <SuggestedInput
              {...suggest}
              label="Paragenese"
              field="companions"
              change={field("companions")}
            />
          </article>
          <div className="stack">
            <article className="form">
              <h2>Erwerb</h2>
              <Field label="Art">
                <RadioGroup
                  layout="horizontal"
                  value={f.kind}
                  onChange={(_, d) => field("kind")(d.value)}
                >
                  {["Eigenfund", "Kauf", "Tausch", ""].map((k) => (
                    <Radio key={k} value={k} label={k || "Unbekannt"} />
                  ))}
                </RadioGroup>
              </Field>
              <Field
                label="Jahr"
                hint={
                  future ? (
                    <Caution>Das Jahr liegt in der Zukunft.</Caution>
                  ) : undefined
                }
                validationMessage={
                  invalidYear ? "Bitte vier Ziffern eingeben." : undefined
                }
              >
                <Input
                  value={f.year}
                  inputMode="numeric"
                  onChange={(_, d) => field("year")(d.value)}
                />
              </Field>
              {(f.kind === "Kauf" ||
                f.kind === "Tausch" ||
                f.source ||
                f.price) && (
                <>
                  <SuggestedInput
                    {...suggest}
                    label="Quelle"
                    field="source"
                    change={field("source")}
                  />
                  <Field label="Kauf- oder Tauschpreis mit Währung">
                    <Input
                      value={f.price}
                      onChange={(_, d) => field("price")(d.value)}
                    />
                  </Field>
                </>
              )}
              <Field
                label={f.currency === "DM" ? "Wert in D-Mark" : "Wert in Euro"}
                validationMessage={
                  invalid
                    ? "Bitte einen Betrag mit höchstens zwei Nachkommastellen eingeben."
                    : undefined
                }
                hint={
                  highValue ? (
                    <Caution>
                      Ungewöhnlich hoher Wert für diese Sammlung. Stimmt das
                      Komma?
                    </Caution>
                  ) : f.currency === "DM" ? (
                    "Alte Werte bleiben in D-Mark."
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
            </article>
            <article>
              <h2>Fotos</h2>
              <p>Die Originale bleiben im bisherigen Ordner.</p>
              <Button type="button" icon={<Add20Regular />} onClick={choose}>
                Fotos hinzufügen …
              </Button>
              {paths.map((path) => (
                <div className="file" key={path}>
                  <span title={path}>{safeName(path)}</span>
                  <Button
                    type="button"
                    aria-label="Auswahl entfernen"
                    appearance="subtle"
                    size="small"
                    icon={<Dismiss16Regular />}
                    onClick={() => attach(paths.filter((p) => p !== path))}
                  />
                </div>
              ))}
            </article>
          </div>
        </div>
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
            onClick={needsConfirmation ? () => void save(true) : undefined}
          >
            {needsConfirmation ? "Trotzdem speichern" : "Speichern"}
          </Button>
          <Button type="button" disabled={saving} onClick={back}>
            Abbrechen
          </Button>
        </div>
      </form>
    </section>
  );
}
