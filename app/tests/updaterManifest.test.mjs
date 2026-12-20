import assert from "node:assert/strict";
import { test } from "node:test";
import { updaterManifest } from "../scripts/updater-manifest.mjs";

const exe = {
  name: "Crystal-journey_0.2.0_x64-setup.exe",
  signature: "win\n",
};
const app = { name: "Crystal-journey.app.tar.gz", signature: "mac" };
const dmg = { name: "Crystal-journey_0.2.0_aarch64.dmg", signature: "dmg" };

test("updater manifest maps bundles to platform keys", () => {
  const manifest = updaterManifest(
    [exe, app, dmg],
    "v0.2.0",
    "o/r",
    new Date(0),
  );
  assert.equal(manifest.version, "0.2.0");
  const windows = {
    signature: "win",
    url: "https://github.com/o/r/releases/download/v0.2.0/Crystal-journey_0.2.0_x64-setup.exe",
  };
  const mac = {
    signature: "mac",
    url: "https://github.com/o/r/releases/download/v0.2.0/Crystal-journey.app.tar.gz",
  };
  assert.deepEqual(manifest.platforms, {
    "windows-x86_64-nsis": windows,
    "windows-x86_64": windows,
    "darwin-aarch64-app": mac,
    "darwin-aarch64": mac,
  });
});

test("updater manifest refuses a release that misses a platform", () => {
  assert.throws(() => updaterManifest([exe], "v0.2.0", "o/r"));
});
