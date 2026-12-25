import assert from "node:assert/strict";
import test from "node:test";
import { arrange, fieldText } from "../src/labels/design.ts";
import { proposedDesign } from "../src/labels/proposedDesign.ts";
import { builtin, readLibrary } from "../src/labels/templates.ts";

const design = {
  name: "Clara",
  preset: "Sammlungsdose",
  box_size_mm: { width: 40.5, height: 30 },
  specimen_id: 48,
};

test("a proposal is a new editable template without the preview specimen", () => {
  const items = [{ field: "mineral" }, { field: "place" }];
  const existing = { ...builtin("Kabinett"), name: "Clara" };
  const saved = proposedDesign({ design, items }, [existing]);
  assert.equal(existing.design.preset, "Kabinett");
  assert.equal(saved.name, "Clara 2");
  assert.equal(saved.sheet.width, 40.5);
  assert.equal(saved.sheet.height, 30);
  assert.equal(saved.design.frame, "double");
  assert.equal(saved.design.items[0].font, "Tinos");
  assert.equal(saved.design.items[0].withCompanions, true);
  assert.equal(
    saved.design.items.find((i) => i.field === "code").visible,
    false,
  );
  const document = JSON.stringify({
    version: 1,
    templates: [saved],
    favorite: "Kabinett",
  });
  assert.doesNotMatch(document, /specimen_id/);
  const library = readLibrary(JSON.parse(document));
  assert.deepEqual(library.unreadable, []);
  assert.deepEqual(
    library.templates[0].design.items
      .filter((i) => i.visible)
      .map((i) => i.field),
    ["mineral", "place"],
  );
});

test("layout overrides, captions and repeated text fields use the editor's renderer", () => {
  const box = { x: 5, y: 10, w: 90, h: 25 };
  const saved = proposedDesign(
    {
      design: {
        ...design,
        ink: "#123456",
        paper: "#fefefe",
        frame: "none",
        caption: "Archiv",
      },
      items: [
        {
          field: "mineral",
          box,
          font: "Serif",
          size: 12,
          align: "right",
          bold: false,
          with_companions: false,
          color: "#aabbcc",
        },
        { field: "caption" },
        { field: "text", text: "Nr. {Nummer}" },
        { field: "text", text: "Fundort {Locality}" },
      ],
    },
    [],
  );
  const { design: result, sheet } = saved;
  assert.equal(result.ink, "#123456");
  assert.equal(result.paper, "#fefefe");
  assert.equal(result.frame, "none");
  assert.deepEqual(arrange(result, sheet)[0], box);
  const [title, caption, number, place] = result.items;
  assert.equal(title.font, "Serif");
  assert.equal(title.size, 12);
  assert.equal(title.align, "right");
  assert.equal(title.bold, false);
  assert.equal(title.color, "#aabbcc");
  assert.equal(caption.color, "#123456");
  assert.equal(number.color, "#123456");
  const row = {
    code: "M1",
    place: "Clara",
    mineral: "Fluorit",
    companions: "Baryt",
  };
  assert.equal(fieldText(title, result, row), "Fluorit");
  assert.equal(fieldText(caption, result, row), "Archiv");
  assert.equal(fieldText(number, result, row), "Nr. M1");
  assert.equal(fieldText(place, result, row), "Fundort Clara");
});

test("design proposals go through the same validation as imported designs", () => {
  for (const items of [
    [],
    [{ field: "source" }],
    [{ field: "code" }, { field: "code" }],
    [{ field: "code", box: { x: 10, y: 10, w: 100, h: 20 } }],
    [{ field: "text", text: "a".repeat(501) }],
    [{ field: "place", color: "url(https://example.invalid)" }],
  ]) {
    assert.throws(() => proposedDesign({ design, items }, []));
  }
});

test("the assistant uses the editor presets and keeps copies together across sheets", async () => {
  const { defaults, plan, preview, save } =
    await import("../src/labels/mcp.ts");
  const { locate, planSheet } = await import("../src/labels/packing.ts");
  const { queued, restoreSizes } = await import("../src/labels/order.ts");
  const items = JSON.parse(defaults(JSON.stringify("Kabinett")));
  const layout = {
    design: { ...design, preset: "Kabinett", caption: "Archiv" },
    items,
  };
  const draft = JSON.parse(
    save(JSON.stringify({ layout, names: [], lang: "de" })),
  );
  assert.deepEqual(
    draft.design.items.filter((i) => i.visible).map((i) => i.field),
    builtin("Kabinett")
      .design.items.filter((i) => i.visible)
      .map((i) => i.field),
  );
  const drawing = JSON.parse(
    preview(JSON.stringify({ layout }), (_face, text) => text.length * 0.55),
  );
  assert.ok(drawing.marks.some((m) => m.text === "Archiv"));
  const rows = [
    { id: 3, size: { width: 50, height: 35 } },
    { id: 1, size: null },
  ];
  for (const mode of ["paper", "cut"]) {
    const options = {
      mode,
      format: "A6",
      copies: 20,
      margin_mm: 10,
      gap_mm: 3,
    };
    const result = JSON.parse(plan(JSON.stringify({ layout, rows, options })));
    const job = queued(rows);
    const sheets = planSheet(
      result.sheet,
      rows.length,
      mode,
      restoreSizes(job.ids, job),
    );
    assert.ok(result.pages > 2);
    assert.equal(result.pages, sheets.pages);
    assert.deepEqual(
      result.first_page,
      sheets.page(0).map(({ index, ...slot }) => ({
        ...slot,
        specimen_id: rows[index].id,
      })),
    );
    for (let i = 0; i < result.pages; i++)
      for (const slot of sheets.page(i))
        assert.equal(locate(sheets, slot.index, i), i);
  }
});
