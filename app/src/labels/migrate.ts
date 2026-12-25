import { request } from "../api";

// Vor der ersten Sicherung übernehmen, auch wenn der Editor noch nicht geöffnet wurde.
let pending: Promise<void> | undefined;
const legacyKeys = [
  "labels.templates.v1",
  "labels.draft.v1",
  "labels.default.v1",
];
export function migrateDesigns() {
  return (pending ??= migrate().catch((error: unknown) => {
    pending = undefined;
    throw error;
  }));
}
async function migrate() {
  const entries = legacyKeys.map((key) => localStorage.getItem(key));
  if (!entries.some(Boolean)) return;
  const { legacyLibrary } = await import("./templates");
  const document = legacyLibrary(entries);
  if (!document) return;
  const saved = await request<boolean>("storeLabelLibrary", {
    document,
    migrate: true,
  });
  if (saved) {
    for (const key of legacyKeys) localStorage.removeItem(key);
  }
}
