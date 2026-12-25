import { useLayoutEffect, useRef, useState } from "react";
import {
  Button,
  Popover,
  PopoverSurface,
  PopoverTrigger,
} from "@fluentui/react-components";
import {
  AlignCenterHorizontal20Regular,
  AlignCenterVertical20Regular,
  BorderInside20Regular,
  Grid20Regular,
  QuestionCircle20Regular,
  Target20Regular,
} from "@fluentui/react-icons";
import { FieldTools, mm, type EditProps } from "./Controls";
import type { Box } from "./design";
import type { Sheet } from "./sheet";
import type { Guides } from "./alignment";

function Help() {
  return (
    <Popover positioning="below-end">
      <PopoverTrigger disableButtonEnhancement>
        <Button
          appearance="subtle"
          size="small"
          title="Bedienung und Tastenkürzel"
          aria-label="Bedienung und Tastenkürzel"
          icon={<QuestionCircle20Regular />}
        />
      </PopoverTrigger>
      <PopoverSurface className="labelHelp" aria-label="Bedienung">
        <h2>Bedienung</h2>
        <dl>
          <dt>Vorschau</dt>
          <dd>
            Bei leerem Druckauftrag siehst du eine Beispielstufe. Beim Drucken
            passt sich das Design an die Größe jeder Dose an.
          </dd>
          <dt>Verschieben</dt>
          <dd>Feld ziehen oder mit den Pfeiltasten fein verschieben.</dd>
          <dt>Größe ändern</dt>
          <dd>
            Die Ecke rechts unten ziehen oder Maße in Millimetern eingeben.
          </dd>
          <dt>Einrasten</dt>
          <dd>
            Hilfslinien zeigen die Mitte und Kanten anderer Felder. Halte Alt
            gedrückt, um frei zu ziehen.
          </dd>
          <dt>Zurücksetzen</dt>
          <dd>
            Der runde Pfeil neben den Maßen setzt das Feld wieder an die
            automatische Position.
          </dd>
        </dl>
        <p>Raster und Achsen sind nur im Editor sichtbar.</p>
      </PopoverSurface>
    </Popover>
  );
}

export function EditorToolbar({
  sheet,
  guides,
  setGuides,
  box,
  report,
  ...edit
}: EditProps & {
  sheet: Sheet;
  guides: Guides;
  setGuides: (g: Guides) => void;
  box?: Box;
  report: (message: string) => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  useLayoutEffect(() => {
    const el = ref.current!;
    const resize = new ResizeObserver(() => setWidth(el.clientWidth));
    resize.observe(el);
    return () => resize.disconnect();
  }, []);
  const item = edit.design.items[edit.selection];
  const extra =
    item &&
    ["text", "caption", "provenance", "mineral", "logo"].includes(item.field);
  const overflow = width < (extra ? 865 : 710);
  const showNames = overflow || width >= (extra ? 1040 : 880);
  const tools = (
    <>
      <label className="gridStep" title="Rasterweite in Millimetern">
        Raster
        <select
          value={guides.grid}
          onChange={(e) =>
            setGuides({ ...guides, grid: Number(e.target.value) })
          }
        >
          <option value="0">Aus</option>
          {[0.5, 1, 2, 5, 10].map((n) => (
            <option key={n} value={n}>
              {mm(n)} mm
            </option>
          ))}
        </select>
      </label>
      <Button
        size="small"
        appearance="subtle"
        title="Mittelachsen und Ausrichtungslinien"
        aria-label="Achsen"
        aria-pressed={guides.axes}
        icon={<BorderInside20Regular />}
        onClick={() => setGuides({ ...guides, axes: !guides.axes })}
      >
        {showNames ? "Achsen" : undefined}
      </Button>
      <Button
        size="small"
        appearance="subtle"
        title="An Raster und Achsen einrasten"
        aria-label="Einrasten"
        aria-pressed={guides.snap}
        disabled={!guides.axes && !guides.grid}
        icon={<Target20Regular />}
        onClick={() => setGuides({ ...guides, snap: !guides.snap })}
      >
        {showNames ? "Einrasten" : undefined}
      </Button>
      {box && (
        <>
          <Button
            appearance="subtle"
            size="small"
            title="Feld waagerecht zentrieren"
            aria-label="Waagerecht zentrieren"
            icon={<AlignCenterHorizontal20Regular />}
            onClick={() =>
              edit.update(edit.selection, {
                box: { ...box, x: (100 - box.w) / 2 },
              })
            }
          >
            {overflow ? "Waagerecht zentrieren" : undefined}
          </Button>
          <Button
            appearance="subtle"
            size="small"
            title="Feld senkrecht zentrieren"
            aria-label="Senkrecht zentrieren"
            icon={<AlignCenterVertical20Regular />}
            onClick={() =>
              edit.update(edit.selection, {
                box: { ...box, y: (100 - box.h) / 2 },
              })
            }
          >
            {overflow ? "Senkrecht zentrieren" : undefined}
          </Button>
        </>
      )}
    </>
  );
  return (
    <div ref={ref} className="labelTools">
      <FieldTools
        key={edit.selection}
        {...edit}
        sheet={sheet}
        report={report}
        compact={width < 600}
      />
      {overflow ? (
        <Popover positioning="below-end">
          <PopoverTrigger disableButtonEnhancement>
            <Button
              className="moreGuides"
              title="Raster und Ausrichtung"
              aria-label="Raster und Ausrichtung"
              icon={<Grid20Regular />}
              appearance="subtle"
              size="small"
            >
              {width > 680 ? "Raster" : undefined}
            </Button>
          </PopoverTrigger>
          <PopoverSurface
            className="guideMenu"
            aria-label="Raster und Ausrichtung"
          >
            {tools}
          </PopoverSurface>
        </Popover>
      ) : (
        <div className="inlineGuides">{tools}</div>
      )}
      <Help />
    </div>
  );
}
