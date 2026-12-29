import assert from "node:assert/strict";
import test from "node:test";
import { setLanguage } from "../src/i18n.ts";
import {
  arrange,
  drawLabel,
  expandText,
  fieldText,
  qrIssue,
  textItem,
} from "../src/labels/design.ts";
import {
  formats,
  forNextSheet,
  orderSheet,
  parseMm,
  printPreferences,
  queued,
  queueMatches,
  toggleGroup,
  restoreSizes,
  savePreferences,
  standardPrint,
  validSettings,
} from "../src/labels/order.ts";
import { planSheet } from "../src/labels/packing.ts";
import {
  inspectJob,
  inspectLabel,
  smallMarks,
} from "../src/labels/preflight.ts";
import { localSpecimen, specimen } from "../src/labels/specimen.ts";
import { preview as assistantPreview } from "../src/labels/mcp.ts";
import { prepare } from "../src/labels/output.ts";
import { builtin } from "../src/labels/templates.ts";

const metrics = {
  measure: (_, text) => Array.from(text).length / 2,
  missing: (_, text) => Array.from(text).filter((c) => "✧❖".includes(c)),
};
const row = specimen({
  id: 42,
  code: "M-42",
  mineral: "Fluorit",
  place: "Grube Clara",
  country: "Deutschland",
  form: "ex coll. Beispiel",
  provenance: "",
  companions: "",
  year: "2010",
});
function only(...fields) {
  const template = builtin("Leere Fläche");
  for (const item of template.design.items)
    item.visible = fields.includes(item.field);
  return template;
}
function printText(template, data = row) {
  return drawLabel(
    template,
    arrange(template.design, template.sheet),
    data,
    metrics.measure,
  )
    .marks.filter((mark) => mark.kind === "text")
    .map((mark) => mark.text)
    .join(" ");
}

test("print fields come from the offline reference, never from a previous specimen", (t) => {
  t.after(() => setLanguage("de"));
  assert.equal(row.formula, "CaF₂");
  assert.equal(row.system, "kubisch");
  const template = builtin("Systematik");
  assert.match(printText(template), /Strunz 3\.AB\.25/);
  assert.match(printText(template), /Lapis III\/A\.08-010/);
  assert.match(
    printText(template, { ...row, lapisGroup: true, lapis: "III/A.08" }),
    /Lapis-Gruppe III\/A\.08/,
  );
  const unknown = specimen({
    ...row,
    mineral: "Erfundener Stein ohne Datensatz",
  });
  for (const key of ["system", "strunz", "lapis", "formula"])
    assert.equal(unknown[key], "");
  setLanguage("en");
  assert.equal(specimen(row).system, "cubic");
});

test("local labels resolve corrections by species or exact name without exposing notes to printing or MCP", (t) => {
  t.after(() => setLanguage("de"));
  const mineralEdits = {
    Q13089: {
      name: "Arsenoklasit",
      values: { lapis: "VII/B.11-010", system: "monoklin" },
      note: "Privat",
    },
    "name:fluorapophyllit": {
      name: "Fluorapophyllit",
      values: { formula: "Eigene Angabe" },
      note: "",
    },
  };
  const label = (mineral) =>
    localSpecimen({ ...row, mineral }, undefined, mineralEdits);
  const local = label("Arsenoklasit");
  assert.equal(local.lapisGroup, false);
  assert.match(printText(builtin("Systematik"), local), /Lapis VII\/B\.11-010/);
  assert.doesNotMatch(JSON.stringify(local), /Privat/);
  setLanguage("en");
  assert.equal(label("Arsenoklasit").system, "monoclinic");
  assert.equal(label("Fluorapophyllit").formula, "Eigene Angabe");
  assert.notEqual(label("Fluorapophyllit-(K)").formula, "Eigene Angabe");
  const input = { ...row, mineral: "Fluorapophyllit", mineralEdits };
  assert.equal(specimen(input).formula, "");
  const layout = {
    design: {
      name: "Test",
      preset: "Leere Fläche",
      box_size_mm: { width: 60, height: 30 },
    },
    items: [{ field: "text", text: "Test {Formula}" }],
  };
  const drawing = JSON.parse(
    assistantPreview(
      JSON.stringify({ layout, row: input, mineralEdits }),
      metrics.measure,
    ),
  );
  assert.deepEqual(
    drawing.marks.map((m) => m.text),
    ["Test"],
  );
});

test("the local preview and the checked drawing used for PDF and print share edited values for aliases", async (t) => {
  const input = { ...row, id: 42, mineral: "Flussspat" };
  const edits = {
    Q102151: {
      name: "Fluorit",
      values: { formula: "CaF2", strunz: "3.AB.26" },
      note: "Privat",
    },
  };
  globalThis.window = {
    __TAURI_INTERNALS__: {
      invoke: async (_, { req }) => {
        assert.deepEqual(req, { action: "labelRows", ids: [42] });
        return [input];
      },
    },
  };
  t.after(() => {
    delete globalThis.window;
  });
  const template = builtin("Systematik");
  const { design, sheet } = template;
  const layout = planSheet(sheet, 1, "cut");
  const checked = await prepare(
    [42],
    template,
    layout,
    metrics,
    new AbortController().signal,
    () => {},
    undefined,
    edits,
  );
  const local = localSpecimen(input, undefined, edits);
  assert.equal(
    expandText("{Mineral} {Formel} {Strunz}", local),
    "Flussspat CaF2 3.AB.26",
  );
  const view = drawLabel(
    template,
    arrange(design, sheet),
    local,
    metrics.measure,
  );
  assert.deepEqual(checked.draw(0, layout.page(0)[0]), view.marks);
  assert.equal(specimen(input).formula, "CaF₂");
});

test("custom text substitutes allowed names once in both languages and keeps unknown tokens literal", () => {
  const text =
    "Nr. { NUMMER } · {Number} · {Mineral} · {Formula} · {Kristallsystem} · {Locality} · {Country}";
  assert.equal(
    expandText(text, row),
    "Nr. M-42 · M-42 · Fluorit · CaF₂ · kubisch · Grube Clara · Deutschland",
  );
  const hidden =
    "{Quelle} {source} {Preis} {price} {Erwerbsjahr} {constructor}";
  assert.equal(
    expandText(hidden, { ...row, source: "Test", price: "1000" }),
    hidden,
  );
  assert.equal(
    expandText("{Mineral} {Vorbesitz}", { ...row, mineral: "{Nummer}" }),
    "{Nummer} ",
  );
  const template = only();
  template.design.items.push({ ...textItem(), text: "Nr. {Number}" });
  assert.equal(printText(template), "Nr. M-42");
});

test("field summaries follow the label text for combined minerals, locality and placeholders", () => {
  const { design } = builtin("Sammlungsdose");
  const data = {
    ...row,
    companions: "Baryt, Quarz",
    place: "Grube Clara, Deutschland",
  };
  const summary = (field) =>
    fieldText(
      design.items.find((i) => i.field === field),
      design,
      data,
    );
  assert.equal(summary("mineral"), "Fluorit Baryt Quarz");
  assert.equal(summary("place"), "Grube Clara, Deutschland");
  for (const item of design.items)
    if (item.field === "country" || item.field === "companions")
      item.visible = true;
  assert.equal(summary("mineral"), "Fluorit");
  assert.equal(summary("place"), "Grube Clara");
  assert.equal(
    fieldText({ ...textItem(), text: "Nr. {Number}" }, design, data),
    "Nr. M-42",
  );
  assert.equal(summary("qr"), "M-42");
});

test("the explicit specimen owner is the only fallback for an empty design override", () => {
  const template = only("provenance");
  assert.equal(printText(template), "");
  const own = { ...row, provenance: "Sammlung A" };
  assert.equal(printText(template, own), "Sammlung A");
  const field = template.design.items.find((i) => i.field === "provenance");
  field.text = "Sammlung B";
  assert.equal(printText(template, own), "Sammlung B");
  field.visible = false;
  assert.equal(printText(template, own), "");
});

test("the check reaches later sheets, reports each specimen once for all copies and uses the actual slot size", async () => {
  const template = only("mineral", "qr");
  template.sheet = { ...orderSheet, copies: 2 };
  const rows = Array.from({ length: 42 }, (_, i) => ({
    ...row,
    code: String(i + 1),
  }));
  rows[22] = { ...row, code: "", mineral: "Fluorit✧✧❖" };
  rows[40] = { ...row, code: "ä".repeat(257) };
  const plan = planSheet(
    template.sheet,
    rows.length,
    "cut",
    new Map([[39, { width: 10, height: 10 }]]),
  );
  assert.ok(plan.pages > 1);
  const prepared = await inspectJob(
    rows,
    template,
    plan,
    metrics,
    new AbortController().signal,
    () => {},
  );
  const affected = prepared.issues.map((i) => i.index);
  assert.deepEqual(affected, [22, 39, 40]);
  const [missing, tiny, long] = prepared.issues;
  const preview = drawLabel(
    template,
    arrange(template.design, template.sheet),
    rows[22],
    metrics.measure,
  );
  assert.deepEqual(
    inspectLabel(preview, rows[22], metrics, 22, missing.page),
    missing,
  );
  assert.ok(missing.page > 0);
  assert.ok(
    plan.page(missing.page).some((slot) => slot.index === missing.index),
  );
  assert.match(missing.reasons.join(" "), /QR-Code fehlt/);
  assert.match(missing.reasons.join(" "), /✧ ❖/);
  assert.match(tiny.reasons.join(" "), /Kleine Schrift/);
  assert.match(tiny.reasons.join(" "), /Kleiner QR-Code/);
  assert.match(long.reasons.join(" "), /zu lang/);
  assert.ok(prepared.issues.every((i) => !i.blocked));
  assert.equal(qrIssue("ä".repeat(256)), undefined);
  assert.ok(qrIssue("ä".repeat(257)));
  assert.equal(
    prepared.draw(22, {}).some((m) => m.qr),
    false,
  );
  assert.equal(
    prepared.draw(1, {}).some((m) => m.qr),
    true,
  );
});

test("a frame and divider do not turn a missing QR code into a printable label", async () => {
  const template = only("qr", "rule");
  template.design.frame = "double";
  const plan = planSheet(orderSheet, 2, "cut");
  const rows = [row, { ...row, code: " " }];
  const prepared = await inspectJob(
    rows,
    template,
    plan,
    metrics,
    new AbortController().signal,
    () => {},
  );
  assert.deepEqual(
    prepared.issues.filter((i) => i.blocked).map((i) => i.index),
    [1],
  );
  assert.match(prepared.issues.at(-1).reasons[0], /Leeres Etikett/);
  assert.deepEqual(
    smallMarks([
      {
        marks: [
          { kind: "path", scale: 0.01 },
          { kind: "path", qr: true, scale: 0.3 },
        ],
      },
    ]),
    [],
  );
  const controller = new AbortController();
  controller.abort();
  await assert.rejects(
    inspectJob(rows, template, plan, metrics, controller.signal, () => {}),
    { name: "AbortError" },
  );
});

test("queue searches keep print positions and selections across filters", () => {
  const { rows } = queued([
    { id: 8, size: null, code: "M-008", mineral: "Quarz" },
    { id: 4, size: null, code: "M-004", mineral: "Wüstit" },
    { id: 9, size: null, code: "M-009", mineral: "Quarz" },
  ]);
  assert.deepEqual(queueMatches(rows, "  "), [0, 1, 2]);
  assert.deepEqual(queueMatches(rows, "QUARZ"), [0, 2]);
  assert.deepEqual(queueMatches(rows, " 004   wustit"), [1]);
  assert.deepEqual(queueMatches(rows, "M-009 Wüstit"), []);
  const selected = toggleGroup(new Set([4, 8]), [8, 9]);
  assert.deepEqual([...selected], [4, 8, 9]);
  assert.deepEqual([...toggleGroup(selected, [8, 9])], [4]);
  assert.deepEqual([...selected], [4, 8, 9]);
});

test("queue order and box sizes follow the specimen even when it matches the job default", () => {
  const size = { width: 40, height: 30 };
  const job = queued([
    { id: 29, size: null, code: "29", mineral: "Quarz" },
    { id: 18, size, code: "18", mineral: "Topas" },
    { id: 40, size: { width: 25, height: 25 }, code: "40", mineral: "Pyrit" },
  ]);
  assert.deepEqual(job.ids, [29, 18, 40]);
  assert.deepEqual([...restoreSizes([18, 29, 55], job)], [[0, size]]);
  assert.ok(
    planSheet(orderSheet, 3, "manual", restoreSizes(job.ids, job)).error,
  );
  assert.equal(planSheet(orderSheet, 3, "manual").error, null);
  assert.deepEqual(job.byId.get(40), { width: 25, height: 25 });
  assert.equal(parseMm(" 27,5 "), 27.5);
  assert.equal(parseMm("5080"), 5080);
  for (const input of ["", "-4", "0", "2,1.3", "1e5", "NaN", "5080.001"])
    assert.equal(parseMm(input), undefined);
});

test("only reusable settings follow the next sheet, with safe fallback for damaged device data", (t) => {
  const original = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
  t.after(() => {
    if (original) Object.defineProperty(globalThis, "localStorage", original);
    else delete globalThis.localStorage;
  });
  let body;
  Object.defineProperty(globalThis, "localStorage", {
    configurable: true,
    value: {
      setItem: (_, text) => {
        body = text;
      },
      getItem: () => body,
    },
  });
  const sheet = {
    ...orderSheet,
    format: "A5",
    start: 3,
    copies: 2,
    gapY: 3.5,
    left: 7,
  };
  const settings = {
    sheet,
    mode: "manual",
    ruler: true,
    marks: false,
    design: "PRIVATE",
    activeId: 123,
  };
  const next = forNextSheet(settings);
  assert.equal(next.sheet.start, 1);
  assert.equal(next.sheet.copies, 2);
  assert.equal(sheet.start, 3);
  assert.ok(validSettings(settings));
  for (const patch of [
    { mode: "bad" },
    { marks: "no" },
    { sheet: { ...sheet, format: ["A5"] } },
    { sheet: { ...sheet, gapX: -1 } },
    { sheet: null },
    { sheet: { ...sheet, copies: 200000 } },
  ])
    assert.equal(validSettings({ ...settings, ...patch }), false);
  const profiles = [{ name: "A5 klein", ...next }];
  const sizes = [{ width: 23.5, height: 26 }];
  savePreferences({ last: settings, profiles, sizes });
  assert.doesNotMatch(body, /PRIVATE|activeId/);
  assert.deepEqual(printPreferences(), { last: next, profiles, sizes });
  assert.deepEqual(formats(sizes).slice(3), sizes);
  body = JSON.stringify({
    last: null,
    profiles: [null, ...profiles],
    sizes: [...sizes, { width: 0 }, null],
  });
  assert.deepEqual(printPreferences(), {
    last: standardPrint,
    profiles,
    sizes,
  });
  body = "{";
  assert.deepEqual(printPreferences(), {
    last: standardPrint,
    profiles: [],
    sizes: [],
  });
});
