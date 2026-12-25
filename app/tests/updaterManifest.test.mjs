import assert from "node:assert/strict";
import { test } from "node:test";
import { updaterManifest } from "../scripts/updater-manifest.mjs";

const exe = {
  name: "Crystal-journey_0.2.0_x64-setup.exe",
  signature: "win\n",
};
const app = { name: "Crystal-journey.app.tar.gz", signature: "mac" };
const dmg = { name: "Crystal-journey_0.2.0_aarch64.dmg", signature: "dmg" };
const appImage = {
  name: "Crystal-journey_0.2.0_amd64.AppImage",
  signature: "linux\n",
};

test("updater manifest maps bundles to platform keys", () => {
  const manifest = updaterManifest(
    [exe, app, dmg, appImage],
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
  const linux = {
    signature: "linux",
    url: "https://github.com/o/r/releases/download/v0.2.0/Crystal-journey_0.2.0_amd64.AppImage",
  };
  assert.deepEqual(manifest.platforms, {
    "windows-x86_64-nsis": windows,
    "windows-x86_64": windows,
    "darwin-aarch64-app": mac,
    "darwin-aarch64": mac,
    "linux-x86_64-appimage": linux,
    "linux-x86_64": linux,
  });
});

test("updater manifest refuses a release that misses a platform", () => {
  const bundles = [exe, app, appImage];
  for (const missing of bundles) {
    const remaining = bundles.filter((bundle) => bundle !== missing);
    assert.throws(() => updaterManifest(remaining, "v0.2.0", "o/r"));
  }
});

test("updater manifest rejects an empty AppImage signature", () => {
  const unsigned = { ...appImage, signature: " \n" };
  assert.throws(() => updaterManifest([exe, app, unsigned], "v0.2.0", "o/r"));
});
