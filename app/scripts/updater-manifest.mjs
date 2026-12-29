// Schreibt latest.json für den Updater aus den Bundles eines Release-Laufs nach stdout.
// Aufruf: node scripts/updater-manifest.mjs <Ordner> <Tag> <owner/repo>
// Jede Plattform braucht ein Bundle und die zugehörige Signatur.
import { readdir, readFile } from "node:fs/promises";
import { basename, join } from "node:path";
import { pathToFileURL } from "node:url";

// Zuerst der Schlüssel mit Installer-Art, den das Plugin bevorzugt, dann der allgemeine.
const PLATFORMS = [
  { suffix: "-setup.exe", keys: ["windows-x86_64-nsis", "windows-x86_64"] },
  { suffix: ".app.tar.gz", keys: ["darwin-aarch64-app", "darwin-aarch64"] },
  { suffix: ".AppImage", keys: ["linux-x86_64-appimage", "linux-x86_64"] },
];

function updatePreview(changelog, version) {
  const lines = changelog.split(/\r?\n/);
  const start = lines.findIndex((line) => line.startsWith(`## ${version} – `));
  if (start < 0) return;

  const features = [];
  let fixes = 0;
  let countingFixes = false;
  for (const line of lines.slice(start + 1)) {
    if (/^#{1,2}\s/.test(line)) break;
    if (/^#{3,6}\s/.test(line)) {
      countingFixes = line.trimEnd() === "### Fehlerbehebungen";
      const feature = line.match(
        /^###\s+(\S.*?)\s+<!--\s*en:\s*(\S.*?)\s*-->\s*$/,
      );
      if (feature) features.push({ de: feature[1], en: feature[2] });
    } else if (countingFixes && /^-\s+\S/.test(line)) {
      fixes++;
    }
  }
  if (features.length || fixes) return { features, fixes };
}

/** @param {{ name: string; signature: string }[]} bundles Dateiname und Inhalt der .sig. */
export function updaterManifest(
  bundles,
  tag,
  repo,
  date = new Date(),
  changelog = "",
) {
  const platforms = {};
  for (const { name, signature: rawSignature } of bundles) {
    const platform = PLATFORMS.find(({ suffix }) => name.endsWith(suffix));
    const signature = rawSignature.trim();
    if (!platform || !signature) continue;
    const url = `https://github.com/${repo}/releases/download/${tag}/${encodeURIComponent(name)}`;
    for (const key of platform.keys) platforms[key] = { signature, url };
  }
  if (Object.keys(platforms).length !== PLATFORMS.length * 2)
    throw new Error("Nicht jede Plattform hat ein signiertes Bundle.");
  const version = tag.replace(/^v/, "");
  const preview = updatePreview(changelog, version);
  return {
    version,
    ...(preview && { preview }),
    pub_date: date.toISOString(),
    platforms,
  };
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  const [directory, tag, repo] = process.argv.slice(2);
  const files = new Set(await readdir(directory, { recursive: true }));
  const bundles = await Promise.all(
    [...files]
      .filter((file) => files.has(`${file}.sig`))
      .map(async (file) => ({
        name: basename(file),
        signature: await readFile(join(directory, `${file}.sig`), "utf8"),
      })),
  );
  const changelog = await readFile(
    new URL("../../CHANGELOG.md", import.meta.url),
    "utf8",
  );
  const manifest = updaterManifest(bundles, tag, repo, new Date(), changelog);
  console.log(JSON.stringify(manifest, null, 2));
}
