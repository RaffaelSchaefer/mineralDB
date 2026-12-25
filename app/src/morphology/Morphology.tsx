import { useId, useMemo, useRef, useState } from "react";
import { Button, Select } from "@fluentui/react-components";
import {
  ArrowReset20Regular,
  ZoomIn20Regular,
  ZoomOut20Regular,
} from "@fluentui/react-icons";
import { Color, Euler, OrthographicCamera, Quaternion, Vector3 } from "three";
import { formNames, modelFor, type Form } from "./forms";
import { crystal } from "./geometry";
import "./morphology.css";

type Mineral = { name: string; id: string; system?: string };

const camera = new OrthographicCamera(-1, 1, 1, -1, 0.1, 10);
camera.position.z = 4;
camera.updateMatrixWorld();

const keyLight = new Vector3(-0.62, 0.69, 0.64).normalize();
const reflection = keyLight
  .clone()
  .add(new Vector3(0, 0, 1))
  .normalize();
const fillLight = new Vector3(0.9, 0.3, 0.25).normalize();
const white = new Color("#fffcf6");

function shade(base: Color, normal: Vector3) {
  const key = Math.max(0, normal.dot(keyLight));
  const fill = Math.max(0, normal.dot(fillLight));
  const specular = Math.max(0, normal.dot(reflection)) ** 16;
  const edge = (1 - normal.z) ** 3;
  const color = base
    .clone()
    .multiplyScalar(0.18 + 1.1 * key + 0.22 * fill)
    .lerp(white, 0.14 * key ** 2 + 0.54 * specular + 0.07 * edge);
  return [
    color.clone().lerp(white, 0.11 + key * 0.15),
    color,
    color.clone().multiplyScalar(0.55),
  ].map((c) => "#" + c.getHexString());
}

const initial = new Quaternion().setFromEuler(new Euler(0.39, -0.56, 0));
const help =
  "Zum Drehen ziehen, klicken oder die Pfeiltasten verwenden. Mit + und − zoomen, mit Pos1 zurücksetzen.";

function Viewer({
  name,
  system,
  model,
}: Mineral & { model: NonNullable<ReturnType<typeof modelFor>> }) {
  const uid = useId();
  const [form, setForm] = useState<Form>(model.forms[0]);
  const [rotation, setRotation] = useState(initial);
  const [zoom, setZoom] = useState(0);
  const drag = useRef<{ id: number; x: number; y: number } | null>(null);
  const moved = useRef(false);
  const { vertices, faces } = useMemo(() => crystal(form), [form]);

  function rotate(x: number, y: number) {
    setRotation((prev) =>
      new Quaternion()
        .setFromEuler(new Euler(y, x, 0))
        .multiply(prev)
        .normalize(),
    );
  }
  function magnify(step: number) {
    setZoom((prev) => Math.max(-3, Math.min(5, prev + step)));
  }
  function reset() {
    setRotation(initial);
    setZoom(0);
  }

  // Orthogonale Projektion direkt als SVG. Die Modelle sind konvex, daher
  // genügen die sichtbaren Flächen, ohne WebGL-Kontext oder Animationsschleife.
  const scale = 101 * 1.2 ** zoom;
  const points = vertices.map((p) => {
    const { x, y } = p.clone().applyQuaternion(rotation).project(camera);
    return `${x * scale},${-y * scale}`;
  });
  const base = new Color(model.color);
  const edges = new Map<string, { line: string; inner: boolean }>();
  const visible = faces.flatMap(({ normal, indices }, i) => {
    const n = normal.clone().applyQuaternion(rotation);
    if (n.z <= 1e-8) return [];
    for (const [j, a] of indices.entries()) {
      const b = indices[(j + 1) % indices.length];
      const key = a < b ? a + "-" + b : b + "-" + a;
      edges.set(key, {
        line: `M${points[a]}L${points[b]}`,
        inner: edges.has(key),
      });
    }
    return [
      {
        id: uid + "-" + i,
        colors: shade(base, n),
        points: indices.map((index) => points[index]).join(" "),
      },
    ];
  });

  return (
    <div className="morphology">
      <div className="morphTools">
        {model.forms.length > 1 ? (
          <Select
            aria-label="Kristallform"
            value={form}
            onChange={(_, data) => {
              setForm(data.value as Form);
              reset();
            }}
          >
            {model.forms.map((item) => (
              <option key={item} value={item}>
                {formNames[item]}
              </option>
            ))}
          </Select>
        ) : (
          <strong>{formNames[form]}</strong>
        )}
        <Button
          size="small"
          appearance="subtle"
          icon={<ZoomOut20Regular />}
          aria-label="Verkleinern"
          title="Verkleinern (−)"
          disabled={zoom === -3}
          onClick={() => magnify(-1)}
        />
        <Button
          size="small"
          appearance="subtle"
          icon={<ZoomIn20Regular />}
          aria-label="Vergrößern"
          title="Vergrößern (+)"
          disabled={zoom === 5}
          onClick={() => magnify(1)}
        />
        <Button
          size="small"
          appearance="subtle"
          icon={<ArrowReset20Regular />}
          aria-label="Ansicht zurücksetzen"
          title="Ansicht zurücksetzen (Pos1)"
          onClick={reset}
        />
      </div>
      <button
        type="button"
        className="morphStage"
        aria-label={
          model.example
            ? `Systembeispiel ${system}, ${formNames[form]} drehen`
            : `${name}, ${formNames[form]} als Modell drehen`
        }
        title={help}
        onClick={(e) => {
          if (!moved.current || e.detail === 0) rotate(Math.PI / 6, 0);
        }}
        onPointerDown={(e) => {
          if (!e.isPrimary || e.button !== 0) return;
          e.currentTarget.setPointerCapture(e.pointerId);
          moved.current = false;
          drag.current = { id: e.pointerId, x: e.clientX, y: e.clientY };
        }}
        onLostPointerCapture={() => {
          drag.current = null;
        }}
        onPointerMove={(e) => {
          const start = drag.current;
          if (!start || start.id !== e.pointerId) return;
          if (
            !moved.current &&
            Math.hypot(e.clientX - start.x, e.clientY - start.y) < 3
          )
            return;
          moved.current = true;
          rotate((e.clientX - start.x) / 78, (e.clientY - start.y) / 78);
          start.x = e.clientX;
          start.y = e.clientY;
        }}
        onKeyDown={(e) => {
          if (e.altKey || e.ctrlKey || e.metaKey) return;
          const step = Math.PI / 12;
          switch (e.key) {
            case "ArrowUp":
              rotate(0, -step);
              break;
            case "ArrowDown":
              rotate(0, step);
              break;
            case "ArrowLeft":
              rotate(-step, 0);
              break;
            case "ArrowRight":
              rotate(step, 0);
              break;
            case "+":
            case "=":
              magnify(1);
              break;
            case "-":
              magnify(-1);
              break;
            case "Home":
            case "0":
              reset();
              break;
            default:
              return;
          }
          e.stopPropagation();
          e.preventDefault();
        }}
      >
        <svg viewBox="-120 -120 240 240" aria-hidden="true">
          <defs>
            {visible.map(({ colors, id }) => (
              <linearGradient key={id} id={id} x2="35%" y2="100%">
                <stop stopColor={colors[0]} />
                <stop offset=".44" stopColor={colors[1]} />
                <stop offset="1" stopColor={colors[2]} />
              </linearGradient>
            ))}
          </defs>
          <g strokeLinejoin="round" strokeLinecap="round">
            {visible.map(({ id, points: face }) => (
              <polygon
                key={id}
                points={face}
                fill={`url(#${id})`}
                stroke={`url(#${id})`}
                strokeWidth="1"
              />
            ))}
            <path
              d={[...edges.values()]
                .filter((e) => e.inner)
                .map((e) => e.line)
                .join("")}
              stroke="#fff"
              strokeWidth="1.25"
              strokeOpacity=".67"
            />
            <path
              d={[...edges.values()]
                .filter((e) => !e.inner)
                .map((e) => e.line)
                .join("")}
              stroke="#152232"
              strokeWidth="1.35"
              strokeOpacity=".58"
            />
          </g>
        </svg>
      </button>
      <div className="morphNote">
        <span aria-live="polite">
          {model.example
            ? `Systembeispiel · ${system}`
            : form === "quartz"
              ? "Modell · unten angeschnitten"
              : `Schematisch · ${faces.length} Flächen`}
        </span>
        <span>Ziehen zum Drehen</span>
      </div>
    </div>
  );
}

export default function Morphology(mineral: Mineral) {
  const model = modelFor(mineral);
  if (!model) return null;
  return <Viewer key={mineral.id} {...mineral} model={model} />;
}
