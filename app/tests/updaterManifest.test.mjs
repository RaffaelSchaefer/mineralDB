import assert from "node:assert/strict";
import { test } from "node:test";
import { updaterManifest } from "../scripts/updater-manifest.mjs";

const exe = {
  name: "Mineraliensammlung_0.2.0_x64-setup.exe",
  signature: "win\n",
};
const app = { name: "Mineraliensammlung.app.tar.gz", signature: "mac" };
const dmg = { name: "Mineraliensammlung_0.2.0_aarch64.dmg", signature: "dmg" };

test("updater manifest maps bundles to platform keys", () => {
  const manifest = updaterManifest(
    [exe, app, dmg],
    "v0.2.0",
    "o/r",
    new Date(0),
  );
  assert.equal(manifest.version, "0.2.0");
  assert.deepEqual(manifest.platforms["windows-x86_64"], {
    signature: "win",
    url: "https://github.com/o/r/releases/download/v0.2.0/Mineraliensammlung_0.2.0_x64-setup.exe",
  });
  assert.equal(manifest.platforms["darwin-aarch64-app"].signature, "mac");
  assert.equal(Object.keys(manifest.platforms).length, 4);
});

test("updater manifest refuses a release that misses a platform", () => {
  assert.throws(() => updaterManifest([exe], "v0.2.0", "o/r"));
});
