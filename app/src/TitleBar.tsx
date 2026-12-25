import { t } from "./i18n";
import {
  Subtract16Regular,
  Square12Regular,
  Dismiss16Regular,
} from "@fluentui/react-icons";
import { getCurrentWindow } from "@tauri-apps/api/window";
import type { Notice } from "./api";

export function TitleBar({ notify }: { notify: Notice }) {
  const reportError = (error: unknown) => notify(String(error), true);
  function toggleMaximize() {
    getCurrentWindow().toggleMaximize().catch(reportError);
  }
  return (
    <header
      data-tauri-drag-region
      onDoubleClick={(e) => {
        if (e.target === e.currentTarget) toggleMaximize();
      }}
    >
      {document.title}
      <button
        className="plain"
        aria-label={t("Minimieren", "Minimize")}
        onClick={() => getCurrentWindow().minimize().catch(reportError)}
      >
        <Subtract16Regular />
      </button>
      <button
        className="plain"
        aria-label={t(
          "Maximieren oder wiederherstellen",
          "Maximize or restore",
        )}
        onClick={toggleMaximize}
      >
        <Square12Regular />
      </button>
      <button
        className="plain close"
        aria-label={t("Schließen", "Close")}
        onClick={() => getCurrentWindow().close().catch(reportError)}
      >
        <Dismiss16Regular />
      </button>
    </header>
  );
}
