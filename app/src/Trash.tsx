import { useState } from "react";
import { Button, Spinner } from "@fluentui/react-components";
import { ArrowUndo20Regular, DeleteRegular } from "@fluentui/react-icons";
import { number, request, useQuery, type Notice } from "./api";
import { locale, t } from "./i18n.ts";

type Entry = {
  id: number;
  code: string;
  mineral: string;
  place: string;
  deletedAt: number;
  expiresAt: number;
};

function date(seconds: number) {
  return new Date(seconds * 1000).toLocaleDateString(locale());
}

export default function Trash({
  refresh,
  notify,
  version,
}: {
  refresh: () => void;
  notify: Notice;
  version: number;
}) {
  const { data: entries, error } = useQuery<Entry[]>("trash", {}, version);
  const [busy, setBusy] = useState(false);
  async function recover(entry: Entry) {
    setBusy(true);
    try {
      await request("recover", { id: entry.id });
      const name = entry.mineral || entry.code || t("Ohne Namen", "Unnamed");
      notify(
        t(`„${name}“ wurde wiederhergestellt.`, `“${name}” was restored.`),
      );
    } catch (e) {
      notify(String(e), true);
    } finally {
      refresh();
      setBusy(false);
    }
  }

  return (
    <section className="collection trash">
      <div className="tools">
        <h1>{t("Papierkorb", "Trash")}</h1>
        {entries && (
          <span className="count">
            {number(entries.length)}{" "}
            {entries.length === 1
              ? t("Stufe", "specimen")
              : t("Stufen", "specimens")}
          </span>
        )}
      </div>
      <p>
        {t(
          "Nach drei Monaten werden Stufen automatisch endgültig gelöscht. Die Fotodateien bleiben erhalten.",
          "Specimens are permanently deleted after three months. Your photo files are kept.",
        )}
      </p>
      {error ? (
        <div role="alert">{error}</div>
      ) : !entries ? (
        <Spinner label={t("Papierkorb wird geladen …", "Loading trash …")} />
      ) : entries.length ? (
        <div className="scroll">
          <table>
            <thead>
              <tr>
                <th>{t("Stufe", "Specimen")}</th>
                <th>{t("Fundort", "Locality")}</th>
                <th>{t("Gelöscht am", "Deleted on")}</th>
                <th>{t("Endgültig gelöscht am", "Scheduled for deletion")}</th>
                <th aria-label={t("Aktion", "Action")} />
              </tr>
            </thead>
            <tbody>
              {entries.map((entry) => (
                <tr key={entry.id}>
                  <td>
                    <strong>
                      {entry.mineral || t("Ohne Namen", "Unnamed")}
                    </strong>
                    <small>{entry.code}</small>
                  </td>
                  <td>{entry.place || "—"}</td>
                  <td>{date(entry.deletedAt)}</td>
                  <td>{date(entry.expiresAt)}</td>
                  <td>
                    <Button
                      disabled={busy}
                      icon={<ArrowUndo20Regular />}
                      onClick={() => recover(entry)}
                    >
                      {t("Wiederherstellen", "Restore")}
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="empty">
          <DeleteRegular />
          <h2>{t("Der Papierkorb ist leer", "Trash is empty")}</h2>
        </div>
      )}
    </section>
  );
}
