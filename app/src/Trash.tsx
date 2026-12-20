import { useState } from "react";
import { Button, Spinner } from "@fluentui/react-components";
import { ArrowUndo20Regular, DeleteRegular } from "@fluentui/react-icons";
import { number, request, useQuery, type Notice } from "./api";

type Entry = {
  id: number;
  code: string;
  mineral: string;
  place: string;
  deletedAt: number;
  expiresAt: number;
};

function date(seconds: number) {
  return new Date(seconds * 1000).toLocaleDateString("de-DE");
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
      notify(
        `„${entry.mineral || entry.code || "Ohne Namen"}“ wurde wiederhergestellt.`,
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
        <h1>Papierkorb</h1>
        {entries && (
          <span className="count">
            {number(entries.length)} {entries.length === 1 ? "Stufe" : "Stufen"}
          </span>
        )}
      </div>
      <p>
        Nach drei Monaten werden Stufen automatisch endgültig gelöscht. Die
        Fotodateien bleiben erhalten.
      </p>
      {error ? (
        <div role="alert">{error}</div>
      ) : !entries ? (
        <Spinner label="Papierkorb wird geladen …" />
      ) : entries.length ? (
        <div className="scroll">
          <table>
            <thead>
              <tr>
                <th>Stufe</th>
                <th>Fundort</th>
                <th>Gelöscht am</th>
                <th>Endgültig gelöscht am</th>
                <th aria-label="Aktion" />
              </tr>
            </thead>
            <tbody>
              {entries.map((entry) => (
                <tr key={entry.id}>
                  <td>
                    <strong>{entry.mineral || "Ohne Namen"}</strong>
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
                      Wiederherstellen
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
          <h2>Der Papierkorb ist leer</h2>
        </div>
      )}
    </section>
  );
}
