import { useMemo, useState } from "react";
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
  Print20Regular,
  Location20Regular,
  ImageRegular,
  Dismiss16Regular,
  LinkDismiss20Regular,
} from "@fluentui/react-icons";
import {
  amount,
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
import { Confirm, Crumb, Photo, printLabels } from "./shared";
type DetailProps = {
  data: Detail;
  parent: string;
  place?: Place;
  convert: boolean;
  back: () => void;
  edit: () => void;
  map: () => void;
  related: () => void;
  notify: Notice;
  refresh: () => void;
};
function Facts({ entries }: { entries: Record<string, string | undefined> }) {
  return (
    <dl>
      {Object.entries(entries)
        .filter(([, v]) => v)
        .map(([k, v]) => (
          <div key={k}>
            <dt>{k}</dt>
            <dd>{v}</dd>
          </div>
        ))}
    </dl>
  );
}
export function Specimen({
  data,
  parent,
  back,
  place,
  convert,
  edit,
  map,
  related,
  notify,
  refresh,
}: DetailProps) {
  const [selected, select] = useState(0);
  const [remove, setRemove] = useState(false);
  const { fields: f, photos, original, id } = data;
  const active = photos[selected] ?? photos[0];
  const title = f.mineral || "Ohne Namen";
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
      <Crumb parent={parent} title={title} back={back} />
      <div className="title">
        <h1>{title}</h1>
        {f.code && (
          <Badge
            appearance="tint"
            color="informative"
            size="large"
            shape="rounded"
          >
            {f.code}
          </Badge>
        )}
      </div>
      <div className="sub">
        {[f.place, data.country].filter(Boolean).join(" · ")}
      </div>
      <div className="tools detailActions">
        <Button icon={<Edit20Regular />} onClick={edit}>
          Bearbeiten
        </Button>
        <Button
          appearance="subtle"
          icon={<Print20Regular />}
          onClick={() => printLabels([id], notify)}
        >
          Etikett drucken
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
      </div>
      <div className="columns details">
        <div>
          <div className="hero">
            {active ? (
              <Photo key={active.id} id={active.id} alt={title} />
            ) : (
              <div className="empty">
                <ImageRegular />
                <h2>Kein Foto verknüpft</h2>
                {!!(original?.Fotolink1 || original?.Fotolink2) && (
                  <p>
                    Der alte Fotoverweis enthält keinen Dateipfad.
                    <br />
                    Wähle die passende Datei auf deinem Rechner aus.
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
                onClick={() => select(i)}
              >
                <Photo id={p.id} thumb alt={safeName(p.path) ?? title} />
              </button>
            ))}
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
                Mineral: title,
                Ausbildung: f.form,
                Paragenese: f.companions,
                Nummer: f.code,
              }}
            />
          </article>
          <article>
            <h2>Fundort</h2>
            <Facts
              entries={{
                Fundstelle: f.place || "Unbekannt",
                Land: data.country,
                Koordinaten:
                  place?.lat != null
                    ? place.lat.toFixed(5) + ", " + place.lon?.toFixed(5)
                    : undefined,
              }}
            />
            {place && place.count > 1 && (
              <Link onClick={related}>
                Alle {number(place.count)} Stufen dieser Fundstelle
              </Link>
            )}
          </article>
          <article>
            <h2>Erwerb und Wert</h2>
            <Facts
              entries={{
                Erwerb: f.kind || "Keine Angabe",
                Quelle: f.source,
                Jahr: f.year,
                Preis: f.price,
                Wert: amount(f, convert),
              }}
            />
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
  const [confirm, setConfirm] = useState(false);
  const changed =
    !data || data.fields.code.toLowerCase() !== f.code.trim().toLowerCase();
  const check = useQuery<string | null>(
    "duplicate",
    { code: changed ? f.code : "", id: data?.id },
    0,
    160,
  );
  const duplicate = changed && check.data;
  const minerals = useMemo(() => new Map(meta.minerals), [meta]);
  const places = useMemo(
    () => new Map(meta.places.map((p) => [p.name, p.count])),
    [meta],
  );
  const field = (k: keyof Fields) => (val: string) => {
    set((v) => ({ ...v, [k]: val }));
    dirty();
  };
  const title = data ? "Stufe bearbeiten" : "Neue Stufe";
  const value = price.trim().replace(",", ".");
  const invalid = !!value && !/^\d{1,12}(\.\d{1,2})?$/.test(value);
  const invalidYear = f.year !== "" && !/^\d{4}$/.test(f.year);
  const blocked = saving || !f.mineral.trim() || invalid || invalidYear;
  async function save(confirmed: boolean) {
    if (blocked) return;
    setSaving(true);
    setError("");
    setConfirm(false);
    try {
      const id = await request<number>("save", {
        id: data?.id,
        fields: { ...f, cents: value ? Math.round(Number(value) * 100) : null },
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
  function hints(items: Map<string, number>, text: string, listId: string) {
    const q = text.trim().toLowerCase();
    const matches = [];
    for (const [name] of items) {
      if (name.toLowerCase().includes(q)) matches.push(name);
      if (matches.length === 25) break;
    }
    return (
      <datalist id={listId}>
        {matches.map((name) => (
          <option key={name}>{name}</option>
        ))}
      </datalist>
    );
  }
  function known(items: Map<string, number>, text: string) {
    const n = items.get(text.trim());
    return n ? number(n) + (n === 1 ? " Stufe" : " Stufen") : undefined;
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
          if (duplicate) setConfirm(true);
          else void save(false);
        }}
      >
        <div className="columns">
          <article className="form">
            <h2>Stufe</h2>
            <Field
              label="Nummer"
              validationState={duplicate ? "warning" : "none"}
              validationMessage={
                duplicate ? "Schon vergeben an " + duplicate : undefined
              }
            >
              <Input
                // oxlint-disable-next-line jsx-a11y/no-autofocus -- The user explicitly opens the editor to enter a specimen number.
                autoFocus
                value={f.code}
                onChange={(_, d) => field("code")(d.value)}
              />
            </Field>
            <Field required label="Mineral" hint={known(minerals, f.mineral)}>
              <Input
                list="minerals"
                value={f.mineral}
                onChange={(_, d) => field("mineral")(d.value)}
              />
            </Field>
            {hints(minerals, f.mineral, "minerals")}
            <Field label="Fundort" hint={known(places, f.place)}>
              <Input
                list="sites"
                value={f.place}
                onChange={(_, d) => field("place")(d.value)}
              />
            </Field>
            {hints(places, f.place, "sites")}
            <Field label="Ausbildung">
              <Textarea
                resize="vertical"
                rows={2}
                value={f.form}
                onChange={(_, d) => field("form")(d.value)}
              />
            </Field>
            <Field label="Paragenese">
              <Input
                value={f.companions}
                onChange={(_, d) => field("companions")(d.value)}
              />
            </Field>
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
                  <Field label="Quelle">
                    <Input
                      value={f.source}
                      onChange={(_, d) => field("source")(d.value)}
                    />
                  </Field>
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
                hint="Alte Werte bleiben in D-Mark."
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
            type="submit"
            appearance="primary"
            disabled={blocked || check.data === undefined}
          >
            Speichern
          </Button>
          <Button type="button" disabled={saving} onClick={back}>
            Abbrechen
          </Button>
        </div>
      </form>
      {confirm && (
        <Confirm
          title="Nummer bereits vergeben"
          text={
            "Die Nummer " +
            f.code +
            " gehört bereits zu „" +
            duplicate +
            "“. Möchtest du sie trotzdem verwenden? Beide Stufen bleiben getrennt."
          }
          action="Trotzdem speichern"
          accept={() => save(true)}
          cancel={() => setConfirm(false)}
        />
      )}
    </section>
  );
}
