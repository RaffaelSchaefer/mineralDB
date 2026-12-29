import { Tooltip } from "@fluentui/react-components";
import { ArrowCircleDown20Regular } from "@fluentui/react-icons";
import { t } from "./i18n";

export type AvailableUpdate = {
  version: string;
  preview: {
    features: { de: string; en: string }[];
    fixes: number;
  } | null;
};

function UpdatePreview({ version, preview }: AvailableUpdate) {
  const features = preview?.features ?? [];
  const shown = features.slice(0, 3);
  const more = features.length - shown.length;
  return (
    <>
      <strong className="updateVersion">Update {version}</strong>
      {shown.length > 0 && (
        <>
          <strong>{t("Neu", "What’s new")}</strong>
          <ul>
            {shown.map(({ de, en }) => (
              <li key={de}>
                <span>{t(de, en)}</span>
              </li>
            ))}
            {more > 0 && (
              <li>{t(`… und ${more} weitere`, `… and ${more} more`)}</li>
            )}
          </ul>
        </>
      )}
      {preview ? (
        <strong>
          {t(
            `${preview.fixes} Fehler behoben`,
            preview.fixes === 1 ? "1 bug fixed" : `${preview.fixes} bugs fixed`,
          )}
        </strong>
      ) : (
        t(
          "Für diese Version liegt keine Vorschau vor.",
          "No preview is available for this version.",
        )
      )}
    </>
  );
}

export function UpdateButton({
  update,
  showBanner,
}: {
  update: AvailableUpdate;
  showBanner: () => void;
}) {
  return (
    <Tooltip
      relationship="description"
      positioning="after-bottom"
      withArrow
      content={{
        className: "updatePreview",
        children: <UpdatePreview {...update} />,
      }}
    >
      <button
        className="plain nav updateLink"
        aria-label="Update"
        onClick={showBanner}
      >
        <ArrowCircleDown20Regular />
        <span>Update</span>
      </button>
    </Tooltip>
  );
}
