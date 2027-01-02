import { useState } from "react";
import {
  Button,
  CompoundButton,
  MessageBar,
  MessageBarBody,
  Spinner,
} from "@fluentui/react-components";
import {
  Add24Regular,
  ArrowImport24Regular,
  BookOpen24Regular,
  History24Regular,
  LocalLanguage20Regular,
} from "@fluentui/react-icons";
import { rawRequest } from "./api";
import { t, localizeError, type Language } from "./i18n";
import LanguagePicker from "./LanguagePicker";
import { Confirm } from "./shared";
import "./welcome.css";

type Start = "add" | "tour" | "collection" | "restore";
type Props = {
  language: Language;
  changeLanguage: (language: Language) => void;
  startImport: () => void;
  finish: (action: Start) => void;
};

export default function Welcome({
  language,
  changeLanguage,
  startImport,
  finish,
}: Props) {
  const [pending, setPending] = useState<Start>();
  const [confirm, setConfirm] = useState(false);
  const [error, setError] = useState("");
  const busy = !!pending;

  async function begin(action: Start) {
    if (busy) return;
    setConfirm(false);
    setError("");
    setPending(action);
    try {
      if (action === "restore") {
        const previous = await rawRequest<string | null>("restore");
        if (!previous) return;
      } else {
        await rawRequest("dismissImport");
      }
      finish(action);
    } catch (e) {
      setError(String(e));
    } finally {
      setPending(undefined);
    }
  }

  const actions = [
    {
      id: "add",
      onClick: () => begin("add"),
      icon: <Add24Regular />,
      title: t("Erste Stufe anlegen", "Add first specimen"),
      hint: t(
        "Für den Anfang reicht der Mineralname.",
        "All you need is a mineral name.",
      ),
    },
    {
      id: "import",
      onClick: () => {
        setError("");
        startImport();
      },
      icon: <ArrowImport24Regular />,
      title: t("Tabelle importieren", "Import spreadsheet"),
      hint: t(
        "Übernimm deine Sammlung aus Excel, ODS oder CSV.",
        "Import your collection from Excel, ODS or CSV.",
      ),
    },
    {
      id: "tour",
      onClick: () => begin("tour"),
      icon: <BookOpen24Regular />,
      title: t("Rundgang starten", "Take a tour"),
      hint: t(
        "Lerne die wichtigsten Funktionen kennen.",
        "Explore the main features of the app.",
      ),
    },
    {
      id: "restore",
      onClick: () => setConfirm(true),
      icon: <History24Regular />,
      title: t("Sammlung aus Sicherung öffnen", "Restore from a backup"),
      hint: t(
        "Wähle eine Sicherung von Crystal journey (.sqlite).",
        "Choose a Crystal journey backup (.sqlite).",
      ),
    },
  ] as const;

  return (
    <section className="welcome" aria-labelledby="welcome-title">
      <div className="welcome-start">
        <div className="welcome-heading">
          <img width="72" height="72" src="/crystal-journey.svg" alt="" />
          <div>
            <h1 id="welcome-title">
              {t(
                "Willkommen bei Crystal journey",
                "Welcome to Crystal journey",
              )}
            </h1>
            <p>
              {t(
                "Deine Sammlung wird auf diesem Gerät gespeichert.",
                "Your collection is stored on this device.",
              )}
            </p>
          </div>
        </div>
        <div className="welcome-actions">
          {actions.map(({ id, icon, title, hint, onClick }) => (
            <CompoundButton
              key={id}
              appearance={id === "add" ? "primary" : "secondary"}
              icon={icon}
              aria-label={title}
              aria-describedby={id + "-hint"}
              secondaryContent={{ id: id + "-hint", children: hint }}
              disabledFocusable={busy}
              onClick={onClick}
            >
              {title}
            </CompoundButton>
          ))}
        </div>
        {busy && (
          <Spinner
            size="tiny"
            label={
              pending === "restore"
                ? t("Sicherung wird geöffnet …", "Opening backup…")
                : t("Sammlung wird geöffnet …", "Opening collection…")
            }
          />
        )}
        {error && (
          <MessageBar intent="error">
            <MessageBarBody>{localizeError(error)}</MessageBarBody>
          </MessageBar>
        )}
        <div className="welcome-tools">
          <label htmlFor="pref-language" title="Sprache / Language">
            <LocalLanguage20Regular />
            <LanguagePicker
              value={language}
              change={changeLanguage}
              disabled={busy}
            />
          </label>
          <Button
            appearance="subtle"
            disabled={busy}
            onClick={() => begin("collection")}
          >
            {t("Überspringen", "Skip")}
          </Button>
        </div>
      </div>
      {confirm && (
        <Confirm
          title={t("Sammlung wiederherstellen?", "Restore collection?")}
          text={t(
            "Die Sicherung ersetzt die leere Sammlung. Sie enthält deine Stufen und die Pfade zu deinen Fotos. Die Fotodateien bleiben an ihrem Speicherort. Nach der Wiederherstellung ist der KI-Zugriff ausgeschaltet.",
            "The backup replaces the empty collection with your specimens and photo paths. The photo files stay in their original location. AI access will be off after the restore.",
          )}
          action={t("Sicherung auswählen …", "Select backup…")}
          accept={() => begin("restore")}
          cancel={() => setConfirm(false)}
        />
      )}
    </section>
  );
}
