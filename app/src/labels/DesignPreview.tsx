import { useEffect, useState } from "react";
import { Spinner } from "@fluentui/react-components";
import { Info16Regular } from "@fluentui/react-icons";
import { useQuery, type LabelRow } from "../api";
import { t } from "../i18n";
import { LabelProof } from "./Artwork";
import { mm } from "./Controls";
import { arrange, drawLabel, fields, presetName } from "./design";
import { loadFonts, type Metrics } from "./fonts";
import { inspectLabel } from "./preflight";
import { proposedDesign, type Layout } from "./proposedDesign";
import { specimen } from "./specimen";
import { sample } from "./UI";
import "./labels.css";
import "./design-preview.css";

export default function DesignPreview({ layout }: { layout: Layout }) {
  const [metrics, setMetrics] = useState<Metrics | null>();
  useEffect(() => {
    void loadFonts().then(setMetrics, () => setMetrics(null));
  }, []);
  const id = layout.design.specimen_id;
  const { data, error } = useQuery<LabelRow[]>(
    "labelRows",
    id ? { ids: [id] } : null,
  );
  let draft;
  try {
    draft = proposedDesign(layout, []);
  } catch {
    return (
      <p role="alert">
        {t("Ungültiges Etikettendesign.", "Invalid label design.")}
      </p>
    );
  }
  const { design, sheet } = draft;
  const row = data?.[0];
  const loading = id && !data && !error;
  const entry = row ? specimen(row) : sample();
  const drawing =
    metrics &&
    !loading &&
    drawLabel(draft, arrange(design, sheet), entry, metrics.measure);
  const issue =
    metrics && drawing && inspectLabel(drawing, entry, metrics, 0, 0);
  const summary = design.items
    .filter((item) => item.visible)
    .map(({ field, text }) =>
      text
        ? t(`${fields[field]()} „${text}“`, `${fields[field]()} “${text}”`)
        : fields[field](),
    );
  const preset = presetName(design.preset);
  return (
    <>
      <div className="reviewName">
        <h2>
          {layout.design.name}
          <span>
            {mm(sheet.width)} × {mm(sheet.height)} mm
          </span>
        </h2>
        <p>
          {t(
            `Etikettendesign auf Basis von „${preset}“`,
            `Label design based on “${preset}”`,
          )}
        </p>
      </div>
      <div className="proposedLabel">
        {metrics === null ? (
          <p role="alert">
            {t(
              "Die Schriften konnten nicht geladen werden.",
              "The fonts could not be loaded.",
            )}
          </p>
        ) : drawing ? (
          <LabelProof
            size={sheet}
            design={design}
            drawing={drawing}
            label={t("Etikettenvorschau", "Label preview")}
          />
        ) : (
          <Spinner label={t("Vorschau wird geladen …", "Loading preview …")} />
        )}
      </div>
      <dl className="proposalFacts">
        {!loading && (
          <div>
            <dt>{t("Vorschau", "Preview")}</dt>
            <dd>
              {row
                ? [row.code, row.mineral].filter(Boolean).join(" · ")
                : id
                  ? t(
                      "Die Stufe ist nicht verfügbar. Die Vorschau zeigt eine Beispielstufe.",
                      "Specimen unavailable. The preview shows a sample specimen.",
                    )
                  : t("Beispielstufe", "Sample specimen")}
            </dd>
          </div>
        )}
        <div>
          <dt>{t("Sichtbare Felder", "Visible fields")}</dt>
          <dd>{summary.join(", ")}</dd>
        </div>
      </dl>
      {issue && <p className="labelTiny">{issue.reasons.join(" · ")}</p>}
      <p className="reviewNote">
        <Info16Regular />
        {t(
          "Beim Übernehmen wird der Entwurf als neues Design unter „Etiketten → Designs“ gespeichert.",
          "Accepting saves a new design under Labels → Designs.",
        )}
      </p>
    </>
  );
}
