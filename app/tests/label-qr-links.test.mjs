import assert from "node:assert/strict";
import test from "node:test";
import { setLanguage } from "../src/i18n.ts";
import {
  arrange,
  drawLabel,
  fieldText,
  maxQrBytes,
  qrContent,
  qrLinkIssue,
} from "../src/labels/design.ts";
import { inspectJob, inspectLabel } from "../src/labels/preflight.ts";
import { builtin, importDesign, readLibrary } from "../src/labels/templates.ts";

const metrics = { measure: (_, text) => text.length / 2, missing: () => [] };
function qrOnly(link) {
  const template = builtin("Leere Fläche");
  template.design.qrLink = link;
  template.design.items.find((item) => item.field === "qr").visible = true;
  return template;
}
function draw(template, code) {
  return drawLabel(
    template,
    arrange(template.design, template.sheet),
    { code },
    metrics.measure,
  );
}

test("a fixed link needs no specimen number and rescales for each label", () => {
  const link = "https://museum.example/collection?show=all#minerals";
  const template = qrOnly("  " + link + "  ");
  const first = draw(template, "");
  assert.deepEqual(first, draw(qrOnly(), link));
  assert.deepEqual(draw(template, "A-12"), first);
  assert.equal(inspectLabel(first, { code: "" }, metrics, 0, 0), undefined);
  template.sheet.width *= 2;
  const enlarged = draw(template, "").marks.find((mark) => mark.qr);
  const original = first.marks.find((mark) => mark.qr);
  assert.equal(enlarged.d, original.d);
  assert.ok(enlarged.scale > original.scale);
  template.design.qrLink = "http://museum.example/other";
  assert.notEqual(
    draw(template, "").marks.find((mark) => mark.qr).d,
    original.d,
  );
});

test("QR fields resolve public number placeholders once in URLs and summaries", () => {
  const template = qrOnly(
    "https://example.org/{ Nummer }?id={Number}#{NUMMER}",
  );
  const { design } = template;
  const item = design.items.find((i) => i.field === "qr");
  const code = "A/Ä &?#%{Number}";
  const part = "A%2F%C3%84%20%26%3F%23%25%7BNumber%7D";
  const value = `https://example.org/${part}?id=${part}#${part}`;
  assert.equal(fieldText(item, design, { code }), value);
  assert.deepEqual(draw(template, code), draw(qrOnly(), value));
  assert.deepEqual(
    draw(template, "A"),
    draw(qrOnly(), "https://example.org/A?id=A#A"),
  );
  assert.deepEqual(draw(template, code), draw(qrOnly(), value));
});

test("invalid addresses and unknown or misplaced placeholders never fall back to a plain number", () => {
  for (const link of [
    "",
    "https://",
    "museum.example/a",
    "https:///path",
    "https://example.org:90000",
    "https://name:password@example.org",
    "https://{Number}.example.org",
    "https://example.org/{source}",
    "https://example.org/line\nbreak",
    "file:///local",
    "javascript:alert(1)",
    "data:text/html,test",
  ]) {
    assert.ok(qrLinkIssue(link), link);
    const result = draw(qrOnly(link), "A-12");
    assert.ok(result.empty && result.qrProblem, link);
  }
});

test("saved templates preserve QR placeholders and keep legacy number mode", () => {
  const link = "https://museum.example/?item={Number}";
  const saved = (name, value) =>
    JSON.parse(JSON.stringify({ ...qrOnly(value), name }));
  const legacy = saved("Original");
  const linked = saved("Web", link);
  const invalid = saved("Invalid", "javascript:alert(1)");
  const library = readLibrary({
    version: 1,
    templates: [legacy, linked, invalid],
    favorite: "saved:Web",
  });
  assert.deepEqual(library.unreadable, [invalid]);
  assert.deepEqual(draw(library.templates[0], "M-2"), draw(qrOnly(), "M-2"));
  const template = library.templates[1];
  const copy = importDesign({ version: 1, template }, []);
  assert.equal(copy.design.qrLink, link);
  assert.deepEqual(
    draw(copy, "M-2"),
    draw(qrOnly(), "https://museum.example/?item=M-2"),
  );
  assert.throws(() => importDesign({ version: 1, template: invalid }, []));
});

test("link preflight checks expanded UTF-8 length, missing IDs and physical module size", async (t) => {
  t.after(() => setLanguage("de"));
  const prefix = "https://museum.example/option/";
  const full = prefix + "a".repeat(maxQrBytes - prefix.length - 2) + "ä";
  assert.equal(qrLinkIssue(full), undefined);
  assert.match(qrLinkIssue(full + "b"), /zu lang/);
  const template = qrOnly(prefix + "{Nummer}");
  const rows = ["A-12", "", "ä".repeat(90), "a".repeat(300)].map((code) => ({
    code,
  }));
  const result = await inspectJob(
    rows,
    template,
    { pages: 1, page: () => rows.map((_, index) => ({ index })) },
    metrics,
    new AbortController().signal,
    () => {},
  );
  const [missing, long, small] = result.issues;
  assert.deepEqual(
    result.issues.map((i) => i.index),
    [1, 2, 3],
  );
  assert.ok(missing.blocked && long.blocked && !small.blocked);
  assert.match(missing.reasons.join(" "), /Stufennummer/);
  assert.match(long.reasons.join(" "), /Link ist zu lang/);
  assert.match(small.reasons.join(" "), /Kleiner QR-Code/);
  for (const [i, row] of rows.entries()) {
    const label = draw(template, row.code);
    assert.deepEqual(
      inspectLabel(label, row, metrics, i, 0),
      result.issues.find((issue) => issue.index === i),
    );
    assert.deepEqual(result.draw(i, {}), label.marks);
  }
  setLanguage("en");
  assert.match(qrContent("", template.design.qrLink).issue, /specimen number/);
  assert.match(qrContent("", "").issue, /Enter a QR code link/);
});
