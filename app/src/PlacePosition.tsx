import { useEffect, useRef, useState } from "react";
import { Button, Field, Input } from "@fluentui/react-components";
import {
  Edit16Regular,
  Location20Regular,
  LocationDismiss20Regular,
} from "@fluentui/react-icons";
import {
  Marker,
  type Map as MapLibre,
  type LngLat,
  type MapMouseEvent,
} from "maplibre-gl";
import { number, request, type Notice, type Place } from "./api";
import {
  coordinateLabel,
  formatCoordinates,
  parseCoordinates,
} from "./coordinates";
import { Confirm } from "./shared";
import { LocationSource } from "./LocationSource";

function fromMap(point: LngLat) {
  return formatCoordinates(
    Number(point.lat.toFixed(6)),
    Number(point.wrap().lng.toFixed(6)),
  );
}

export function PlacePosition({
  place,
  map,
  notify,
  refresh,
  onEditing,
}: {
  place: Place;
  map: MapLibre | null;
  notify: Notice;
  refresh: () => void;
  onEditing: (editing: boolean) => void;
}) {
  const [draft, setDraft] = useState<string>();
  const [typed, setTyped] = useState(false);
  const [check, setCheck] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [saving, setSaving] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const previousView = useRef<{ center: LngLat; zoom: number } | null>(null);
  const { lat: savedLat, lon: savedLon } = place;
  const saved = savedLat != null && savedLon != null;
  const coords = parseCoordinates(draft ?? "");
  const changed =
    coords && (coords.lat !== place.lat || coords.lon !== place.lon);
  const invalid = check && !!draft?.trim() && !coords;
  const lat = changed ? coords.lat : undefined;
  const lon = changed ? coords.lon : undefined;
  const editing = draft !== undefined && (saved || !!draft.trim());
  useEffect(() => {
    onEditing(editing);
    return () => onEditing(false);
  }, [editing, onEditing]);

  useEffect(() => {
    if (!draft?.trim() || coords || check) return;
    const timer = setTimeout(() => setCheck(true), 1000);
    return () => clearTimeout(timer);
  }, [draft, coords, check]);

  function reset() {
    previousView.current = null;
    setDraft(undefined);
    setTyped(false);
    setCheck(false);
  }

  function cancel() {
    if (previousView.current)
      map?.easeTo({ ...previousView.current, duration: 300 });
    reset();
  }

  useEffect(() => {
    if (!map || saving) return;
    function pick(e: MapMouseEvent) {
      setTyped(false);
      setDraft(fromMap(e.lngLat));
    }
    map.on("click", pick);
    return () => {
      map.off("click", pick);
    };
  }, [map, saving]);

  useEffect(() => {
    if (!map || lon === undefined || lat === undefined) return;
    const marker = new Marker({ color: "#c14900", draggable: true })
      .setLngLat([lon, lat])
      .addTo(map);
    marker.getElement().title = "Position durch Ziehen anpassen";
    marker.on("dragend", () => {
      setTyped(false);
      setDraft(fromMap(marker.getLngLat()));
    });
    // Bei einer Eingabe den Punkt in den Ausschnitt holen. Nach einem
    // Kartenklick oder Verschieben bleibt der gewählte Maßstab erhalten.
    const timer = typed
      ? setTimeout(() => {
          previousView.current ??= {
            center: map.getCenter(),
            zoom: map.getZoom(),
          };
          map.easeTo({
            center: [lon, lat],
            zoom: Math.max(11, map.getZoom()),
            duration: 300,
          });
        }, 500)
      : undefined;
    return () => {
      clearTimeout(timer);
      marker.remove();
    };
  }, [map, lon, lat, typed]);

  async function save(clear = false) {
    if (saving || (!clear && !changed)) return;
    setSaving(true);
    setConfirm(false);
    try {
      await request("locate", {
        id: place.id,
        lat: clear ? null : coords?.lat,
        lon: clear ? null : coords?.lon,
      });
      notify(
        clear
          ? "Position entfernt."
          : "Position für " +
              number(place.count) +
              (place.count === 1 ? " Stufe" : " Stufen") +
              " gespeichert.",
      );
      if (!clear && typed && coords) {
        map?.jumpTo({
          center: [coords.lon, coords.lat],
          zoom: Math.max(11, map.getZoom()),
        });
      }
      reset();
      refresh();
    } catch (e) {
      notify(String(e), true);
    } finally {
      setSaving(false);
    }
  }

  if (saved && draft === undefined)
    return (
      <div className="savedPosition">
        <Location20Regular />
        <div>
          <small>
            {place.locationKind === "locality"
              ? "Ort oder Gelände · ungefähre Lage"
              : place.locationKind === "mine"
                ? "Gespeicherte Abbaustelle"
                : "Gespeicherte Position"}
          </small>
          <span>{coordinateLabel(savedLat, savedLon)}</span>
          {place.locationSource && (
            <LocationSource url={place.locationSource} notify={notify} />
          )}
        </div>
        <Button
          appearance="subtle"
          icon={<Edit16Regular />}
          aria-label="Position bearbeiten"
          title="Position bearbeiten"
          onClick={() => {
            setDraft(formatCoordinates(savedLat, savedLon));
            requestAnimationFrame(() => input.current?.select());
          }}
        />
      </div>
    );

  return (
    <form
      className="positionForm"
      onSubmit={(e) => {
        e.preventDefault();
        setCheck(true);
        void save();
      }}
    >
      <Field
        label="Koordinaten"
        hint={
          invalid
            ? undefined
            : !map
              ? "Breitengrad und Längengrad einfügen."
              : changed
                ? "Ziehe die Markierung, um die Position anzupassen."
                : "Auf die Karte klicken oder Breite und Länge einfügen."
        }
        validationMessage={
          invalid
            ? "Erst Breitengrad (−90 bis 90), dann Längengrad (−180 bis 180), z. B. 46,36; 8,19."
            : undefined
        }
      >
        <Input
          ref={input}
          placeholder="z. B. 46,36; 8,19"
          contentBefore={<Location20Regular />}
          autoComplete="off"
          spellCheck={false}
          value={draft ?? ""}
          readOnly={saving}
          onChange={(e, d) => {
            setDraft(d.value);
            setTyped(true);
            setCheck(
              (e.nativeEvent as InputEvent).inputType === "insertFromPaste",
            );
          }}
          onBlur={() => setCheck(true)}
          onKeyDown={(e) => {
            if (e.key === "Escape" && !saving) cancel();
          }}
        />
      </Field>
      {(saved || draft?.trim()) && (
        <div className="tools">
          <Button
            type="submit"
            appearance="primary"
            size="small"
            disabled={!changed || saving}
          >
            Position speichern
          </Button>
          <Button
            type="button"
            size="small"
            appearance="subtle"
            disabled={saving}
            onClick={cancel}
          >
            Abbrechen
          </Button>
          {saved && (
            <Button
              type="button"
              size="small"
              appearance="subtle"
              className="removePosition"
              aria-label="Position entfernen"
              title="Position entfernen"
              icon={<LocationDismiss20Regular />}
              disabled={saving}
              onClick={() => setConfirm(true)}
            />
          )}
        </div>
      )}
      {confirm && (
        <Confirm
          title="Position entfernen?"
          text="Die Fundortangabe bleibt für alle zugehörigen Stufen erhalten."
          action="Position entfernen"
          accept={() => save(true)}
          cancel={() => setConfirm(false)}
        />
      )}
    </form>
  );
}
