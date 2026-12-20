// Schreibt latest.json für den Updater aus den Bundles eines Release-Laufs nach stdout.
// Aufruf: node scripts/updater-manifest.mjs <Ordner> <Tag> <owner/repo>
// Ein Bundle ohne .sig fehlt in der Liste: Der Updater prüft die ganze Datei, ein Eintrag ohne
// Signatur machte alle Plattformen kaputt.
import { readdir, readFile } from "node:fs/promises";
import { basename, join } from "node:path";
import { pathToFileURL } from "node:url";

// Zuerst der Schlüssel mit Installer-Art, den das Plugin bevorzugt, dann der allgemeine.
const PLATFORMS = [
  { suffix: "-setup.exe", keys: ["windows-x86_64-nsis", "windows-x86_64"] },
  { suffix: ".app.tar.gz", keys: ["darwin-aarch64-app", "darwin-aarch64"] },
];

/** @param {{ name: string; signature: string }[]} bundles Dateiname und Inhalt der .sig. */
export function updaterManifest(bundles, tag, repo, date = new Date()) {
  const platforms = {};
  for (const { name, signature } of bundles) {
    const platform = PLATFORMS.find(({ suffix }) => name.endsWith(suffix));
    if (!platform) continue;
    const url = `https://github.com/${repo}/releases/download/${tag}/${encodeURIComponent(name)}`;
    for (const key of platform.keys)
      platforms[key] = { signature: signature.trim(), url };
  }
  if (Object.keys(platforms).length !== PLATFORMS.length * 2)
    throw new Error("Nicht jede Plattform hat ein signiertes Bundle.");
  return {
    version: tag.replace(/^v/, ""),
    pub_date: date.toISOString(),
    platforms,
  };
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  const [directory, tag, repo] = process.argv.slice(2);
  const files = await readdir(directory, { recursive: true });
  const bundles = await Promise.all(
    files
      .filter((file) => file.endsWith(".sig"))
      .map(async (file) => ({
        name: basename(file, ".sig"),
        signature: await readFile(join(directory, file), "utf8"),
      })),
  );
  console.log(JSON.stringify(updaterManifest(bundles, tag, repo), null, 2));
}
