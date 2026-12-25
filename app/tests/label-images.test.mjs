import assert from "node:assert/strict";
import test from "node:test";
import { arrange, drawLabel } from "../src/labels/design.ts";
import { readLogo } from "../src/labels/logo.ts";
import { builtin, importDesign, readLibrary } from "../src/labels/templates.ts";

const image =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAIAAAABCAYAAAD0In+KAAAAEUlEQVR4nGP4z8DgwMDw/z8ADD4DPnyO9wgAAAAASUVORK5CYII=";
const background = { image, opacity: 0.25, fit: "cover" };

test("logo and background retain independent opacity and fit through storage and import", () => {
  const template = { ...builtin("Kabinett"), name: "Mineralien" };
  const legacy = JSON.parse(JSON.stringify(template));
  Object.assign(template.design, {
    logo: image,
    logoOpacity: 0.58,
    background,
  });
  const copy = importDesign(
    JSON.parse(JSON.stringify({ version: 1, template })),
    [template],
  );
  assert.deepEqual(copy.design, template.design);
  const library = readLibrary({
    version: 1,
    favorite: "saved:Mineralien",
    templates: [legacy, copy],
  });
  assert.deepEqual(library.templates, [legacy, copy]);
  for (const change of [
    { logoOpacity: -0.01 },
    { logoOpacity: null },
    { logoOpacity: "0" },
    { background: null },
    { background: {} },
    { background: { ...background, opacity: 1.01 } },
    { background: { ...background, fit: "none" } },
    { background: { ...background, image: "https://example.org/bg.png" } },
    { background: { ...background, image: "data:image/svg+xml,<svg/>" } },
  ]) {
    const invalid = { ...template, design: { ...template.design, ...change } };
    assert.throws(() => importDesign({ version: 1, template: invalid }, []));
    const stored = readLibrary({
      version: 1,
      favorite: "Kabinett",
      templates: [invalid],
    });
    assert.deepEqual(stored.unreadable, [invalid]);
  }
});

test("a graphic can stand alone but never conceals a missing QR or a transparent logo", () => {
  const template = builtin("Leere Fläche");
  const { design, sheet } = template;
  const proof = () =>
    drawLabel(template, arrange(design, sheet), { code: "" }, () => 0);
  assert.ok(proof().empty);
  design.background = { ...background, fit: "contain" };
  assert.equal(proof().empty, false);
  const qr = design.items.find((i) => i.field === "qr");
  qr.visible = true;
  assert.ok(proof().qrProblem && proof().empty);
  qr.visible = false;
  design.background.opacity = 0;
  assert.ok(proof().empty);
  design.items.find((i) => i.field === "logo").visible = true;
  design.logo = image;
  design.logoOpacity = 0;
  assert.ok(proof().empty);
  design.logoOpacity = 0.6;
  assert.equal(proof().empty, false);
});

test("label graphics require the expected file signature even when the MIME type matches", async () => {
  for (const [name, type, content] of [
    ["icon.png", "image/png", "<svg/>"],
    ["icon.JPG", "image/jpeg", "GIF89a"],
    ["image.webp", "image/webp", "RIFF....WAVEfmt "],
    ["photo.gif", "image/gif", "GIF89b"],
  ]) {
    await assert.rejects(
      readLogo(new File([content], name, { type })),
      /SVG, PNG, JPEG, WebP/,
    );
  }
});

test("backgrounds enforce the same size and SVG restrictions before decoding", async () => {
  await assert.rejects(
    readLogo(
      new File([new Uint8Array(1024 * 1024 + 1)], "a.svg"),
      "background",
    ),
    /1 MB/,
  );
  await assert.rejects(
    readLogo(
      new File([new Uint8Array(15 * 1024 * 1024 + 1)], "a.jpg"),
      "background",
    ),
    /15 MB/,
  );
  await assert.rejects(
    readLogo(
      new File(['<svg><style>@import "example.css"</style></svg>'], "a.svg"),
      "background",
    ),
    /eigenständige SVG/,
  );
});
