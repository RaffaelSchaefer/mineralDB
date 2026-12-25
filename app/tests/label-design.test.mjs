import assert from "node:assert/strict";
import test from "node:test";
import {
  arrange,
  createDesign,
  drawLabel,
  presets,
  textItem,
} from "../src/labels/design.ts";
import { defaultSheet } from "../src/labels/sheet.ts";

// Monospaced test font with a half-em advance.
const measure = (_, text) => text.length / 2;
function render(design, row = {}, sheet = defaultSheet) {
  return drawLabel(
    { design, sheet, marks: false },
    arrange(design, sheet),
    row,
    measure,
  );
}

test("a custom logo keeps its relative position and size on a taller label", () => {
  const design = createDesign("Leere Fläche");
  design.logo = "data:image/png;base64,";
  const logo = design.items.find((i) => i.field === "logo");
  logo.visible = true;
  logo.box = { x: 10, y: 25, w: 40, h: 50 };
  assert.deepEqual(render(design).marks, [
    { kind: "logo", box: { x: 6, y: 7.5, w: 24, h: 15 } },
  ]);
  const taller = { ...defaultSheet, width: 40, height: 60 };
  assert.deepEqual(render(design, {}, taller).marks, [
    { kind: "logo", box: { x: 4, y: 15, w: 16, h: 30 } },
  ]);
});

test("long text wraps at words and even a single long word fits inside its box", () => {
  const design = createDesign("Leere Fläche");
  const item = textItem();
  item.box = { x: 10, y: 15, w: 40, h: 70 };
  item.size = 14;
  design.items.push(item);
  for (const text of ["Grube Clara im Schwarzwald", "Klinoferrohornblende"]) {
    item.text = text;
    const { marks } = render(design);
    assert.equal(marks.length > 1, text.includes(" "));
    assert.equal(marks.map((m) => m.text).join(" "), text);
    for (const m of marks) {
      assert.ok(m.x >= 6 - 1e-9);
      assert.ok(m.x + measure(m.face, m.text) * m.size <= 30 + 1e-9);
      assert.ok(m.y > 4.5 && m.y < 25.5);
    }
  }
});

test("an empty or framed blank template prints no data until fields are enabled", () => {
  const design = createDesign("Leere Fläche");
  const row = { mineral: "Quarz", code: "M-001", place: "  " };
  assert.deepEqual(render(design, row), { marks: [], empty: true });
  design.frame = "double";
  assert.ok(render(design, row).empty);
  for (const item of design.items)
    item.visible = item.field === "mineral" || item.field === "place";
  const { marks, empty } = render(design, row);
  assert.equal(empty, false);
  assert.deepEqual(
    marks.filter((m) => m.kind === "text").map((m) => m.text),
    ["Quarz"],
  );
});

test("a QR code depends only on the specimen number and skips missing numbers", () => {
  const design = createDesign("Leere Fläche");
  design.items.find((i) => i.field === "qr").visible = true;
  assert.ok(render(design, { code: "" }).empty);
  const qr = render(design, { code: "A1" });
  assert.equal(qr.empty, false);
  assert.ok(qr.marks.every((m) => m.kind === "path" && m.d && m.scale > 0));
  assert.deepEqual(render(design, { code: "A1", mineral: "Quarz" }), qr);
  assert.notDeepEqual(render(design, { code: "A2" }), qr);
});

test("even with all fields enabled, private acquisition details never reach the label", () => {
  const row = {
    mineral: "Quarz",
    code: "A1",
    place: "Schneeberg",
    country: "Deutschland",
    formula: "SiO₂",
    form: "Druse",
    companions: "Calcit",
    year: "1979",
  };
  const full = {
    ...row,
    source: "Privatperson",
    kind: "Kauf",
    cents: 10000,
    currency: "DM",
  };
  for (const preset of presets) {
    const design = createDesign(preset);
    for (const item of design.items) item.visible = true;
    assert.deepEqual(render(design, full), render(design, row));
  }
});

const sample = {
  mineral: "Traumit",
  companions: "Funkelit, Wolkit",
  code: "MUSTER-X",
  place: "Grube Regenbogen, Sternental, Traumland",
  country: "Traumland",
  form: "ex. coll. Musterarchiv",
};

function printedText(design, row = sample) {
  return render(design, row)
    .marks.filter((m) => m.kind === "text")
    .map((m) => m.text)
    .join(" ");
}

test("Sammlungsdose combines mineral and companions in the title only once", () => {
  const design = createDesign("Sammlungsdose");
  assert.ok(printedText(design).includes("Traumit Funkelit Wolkit"));
  design.items.find((i) => i.field === "companions").visible = true;
  assert.equal(printedText(design).match(/Funkelit/g)?.length, 1);
});

test("Sammlungsdose prints only manually entered provenance, even when the form says ex. coll.", () => {
  const design = createDesign("Sammlungsdose");
  const item = design.items.find((i) => i.field === "provenance");
  const row = {
    ...sample,
    source: "ex. coll. Geheimarchiv",
    kind: "Kauf",
    cents: 12345,
  };
  item.text = "ex. coll. Wunscharchiv";
  assert.match(printedText(design, row), /ex\. coll\. Wunscharchiv/);
  assert.doesNotMatch(
    printedText(design, row),
    /Musterarchiv|Geheimarchiv|Kauf|12345/,
  );
  item.text = "";
  assert.doesNotMatch(
    printedText(design, row),
    /ex\. coll\.|archiv|Kauf|12345/,
  );
});

test("Sammlungsdose keeps the number and a single caption line with a vector star on all box sizes", () => {
  const design = createDesign("Sammlungsdose");
  design.items.find((i) => i.field === "caption").text = "Sammlung ✦ Traumtal";
  for (const [width, height] of [
    [25, 25],
    [40, 30],
    [55, 37],
  ]) {
    const { marks } = render(design, sample, {
      ...defaultSheet,
      width,
      height,
    });
    const find = (text) =>
      marks.find((m) => m.kind === "text" && m.text.trim() === text);
    const code = find(sample.code),
      left = find("Sammlung"),
      right = find("Traumtal");
    const star = marks.find((m) => m.kind === "path" && !m.stroke);
    assert.ok(code && left && right && star);
    assert.ok(code.y > 0 && code.y < left.y && left.y < height);
    assert.equal(left.y, right.y);
    assert.ok(left.x < star.x && star.x < right.x && right.x < width);
    assert.ok(star.scale > 0 && star.d && star.y < left.y);
    assert.ok(!marks.some((m) => m.kind === "text" && m.text.includes("✦")));
  }
});

test("Sammlungsdose keeps the full locality unless the same country is printed separately", () => {
  const design = createDesign("Sammlungsdose");
  const country = design.items.find((i) => i.field === "country");
  country.visible = false;
  assert.ok(printedText(design).includes(sample.place));
  country.visible = true;
  assert.equal(printedText(design).match(/Traumland/g)?.length, 1);
  assert.ok(
    render(design, sample).marks.some((m) => m.text === sample.country),
  );
  assert.ok(
    printedText(design, { ...sample, country: "Wolkenland" }).includes(
      sample.place,
    ),
  );
});
