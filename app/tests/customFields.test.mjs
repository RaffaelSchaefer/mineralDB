import assert from "node:assert/strict";
import test, { afterEach } from "node:test";
import {
  customFilterInput,
  customInputValue,
  customValueError,
  decimalValue,
  formatCustomValue,
} from "../src/customFields.ts";
import { setLanguage } from "../src/i18n.ts";
import { resultMatches } from "../src/matches.ts";
import { syncCustomFields, start, visit, travel } from "../src/navigation.ts";
import { customKey, mergeRules, searchFieldLabel } from "../src/search.ts";

const weight = {
  id: 8,
  name: "Gewicht",
  kind: "number",
  unit: "g",
  visible: true,
};
const date = { id: 9, name: "Erwerbsdatum", kind: "date", unit: "" };
const description = {
  id: 10,
  name: "Beschreibung",
  kind: "multiline",
  unit: "",
};
afterEach(() => setLanguage("de"));

test("decimal input is exact, zero is distinct from a missing value", () => {
  for (const [input, expected] of [
    [" 12,50 ", "12.5"],
    ["+012.500", "12.5"],
    ["-,5", "-0.5"],
    ["-0,00", "0"],
    ["0.000000000000001", "0.000000000000001"],
    ["123456789012345", "123456789012345"],
  ]) {
    assert.equal(decimalValue(input), expected);
    assert.equal(customValueError(weight, input), undefined);
  }
  for (const invalid of [
    "123,",
    "1.000,25",
    "12 g",
    "-",
    "1e2",
    "0.0000000000000001",
    "1234567890123456",
    "NaN",
  ]) {
    assert.equal(decimalValue(invalid), undefined);
    assert.ok(customValueError(weight, invalid));
  }
  assert.equal(customValueError(weight, " "), undefined);
  assert.equal(formatCustomValue(weight, "0"), "0 g");
  assert.equal(formatCustomValue(weight), "");
  assert.equal(customInputValue(weight, "12.5"), "12,5");
  assert.equal(
    formatCustomValue(weight, "0.000000000000001"),
    "0,000000000000001 g",
  );
  setLanguage("en");
  assert.equal(formatCustomValue(weight, "12.5"), "12.5 g");
});

test("incomplete decimal filters allow suggestions but cannot be committed", () => {
  for (const prefix of ["12,", "12.", "-", "-,", "+0.", "-12,"]) {
    const { candidate, error } = customFilterInput(weight, prefix);
    assert.equal(error, undefined);
    assert.equal(candidate, undefined);
    assert.ok(customValueError(weight, prefix));
  }
  for (const invalid of ["12,,", "12,5.", "12 g", "1234567890123456,"]) {
    const { candidate, error } = customFilterInput(weight, invalid);
    assert.ok(error);
    assert.equal(candidate, undefined);
  }
  assert.equal(customFilterInput(weight, "12,50").candidate, "12.5");
  assert.equal(customFilterInput(weight, "0").candidate, "0");
  assert.equal(customFilterInput(weight, "").candidate, "");
  assert.equal(customFilterInput(description, "12,").candidate, "12,");
  assert.ok(customFilterInput(date, "12,").error);
});

test("calendar dates stay local and invalid dates cannot roll over", () => {
  const leap = "2024-02-29";
  for (const valid of ["", leap, "0001-01-01", "9999-12-31", "2000-02-29"])
    assert.equal(customValueError(date, valid), undefined);
  for (const invalid of [
    "2024-02-30",
    "1900-02-29",
    "0000-01-01",
    "29.02.2024",
    "2024-1-2",
    "2024-00-09",
    "2026-04-31",
  ])
    assert.ok(customValueError(date, invalid));
  assert.equal(customInputValue(date, leap), leap);
  assert.equal(formatCustomValue(date, leap), "29.02.2024");
  setLanguage("en");
  assert.equal(formatCustomValue(date, leap), "02/29/2024");
});

test("descriptions preserve line breaks and reject unsupported control characters", () => {
  const text = "Baryt\nauf Fluorit";
  assert.equal(formatCustomValue(description, text), text);
  assert.equal(customValueError(description, text), undefined);
  assert.ok(customValueError({ ...description, kind: "text" }, text));
  assert.ok(customValueError(description, "Würfel\0"));
  assert.ok(customValueError(description, "a".repeat(32768)));
  assert.equal(customValueError(description, "💎".repeat(32767)), undefined);
});

test("rules and highlights use IDs and localized values, including after a rename", () => {
  const key = customKey(weight);
  assert.equal(searchFieldLabel(key, [{ ...weight, name: "Masse" }]), "Masse");
  const rule = { field: customKey(description), value: "Blau", exclude: false };
  const negative = { ...rule, value: " blau ", exclude: true };
  assert.deepEqual(mergeRules([rule], [negative]), [negative]);
  const hits = resultMatches({
    required: ["Zone"],
    rules: [
      rule,
      { field: key, value: "12.5", exclude: false },
      { field: customKey(date), value: "2024-02-29", exclude: false },
    ],
  });
  assert.deepEqual(hits.field(key, "12,5 g"), [[0, 4]]);
  assert.deepEqual(hits.field(customKey(date), "29.02.2024"), [[0, 10]]);
  assert.deepEqual(hits.field(rule.field, "Blaue Zone"), [
    [0, 4],
    [6, 10],
  ]);
  assert.deepEqual(hits.field("form", "Blaue Zone"), [[6, 10]]);
});

test("type changes clear old filters in both directions even for compatible-looking values", () => {
  const field = { ...date, kind: "text", name: "Farbe" };
  const rule = {
    field: customKey(field),
    customKind: field.kind,
    value: "blau",
    exclude: false,
  };
  const keep = { field: customKey(weight), value: "12.5", exclude: false };
  const list = {
    page: "Sammlung",
    focus: null,
    scroll: 42,
    anchor: 17,
    filter: {
      sort: "code",
      desc: false,
      rules: [
        rule,
        { ...rule, value: "2024-02-29", exclude: true },
        { field: rule.field, value: "rot", exclude: false },
        keep,
      ],
      q: "Quarz",
      photos: false,
    },
  };
  const history = travel(
    visit(visit(start(list), { ...list, id: 1 }), list),
    -1,
  );
  const renamed = { ...field, name: "Farbton" };
  assert.equal(syncCustomFields(history, [renamed, weight]), history);
  const updated = syncCustomFields(history, [date, weight]);
  for (const route of [updated.current, ...updated.past, ...updated.future]) {
    assert.deepEqual(route.filter, { ...list.filter, rules: [keep] });
    assert.equal(route.filter, updated.current.filter);
    assert.equal(route.scroll, 0);
    assert.equal(route.anchor, undefined);
  }
  assert.equal(syncCustomFields(updated, [date, weight]), updated);
  assert.equal(syncCustomFields(updated, [field, weight]), updated);
});

test("deleting a field removes stale filters in both navigation directions", () => {
  const rule = { field: customKey(weight), value: "0", exclude: false };
  const other = { field: customKey(date), value: "", exclude: true };
  const list = {
    page: "Sammlung",
    focus: null,
    scroll: 42,
    filter: {
      sort: rule.field,
      desc: true,
      rules: [rule, other],
      q: "Quarz",
      photos: false,
    },
  };
  const history = travel(
    visit(visit(start(list), { ...list, id: 1 }), list),
    -1,
  );
  assert.equal(syncCustomFields(history, [weight, date]), history);
  const updated = syncCustomFields(history, [date]);
  for (const route of [updated.current, ...updated.past, ...updated.future]) {
    assert.deepEqual(route.filter, {
      ...list.filter,
      sort: "code",
      desc: false,
      rules: [other],
    });
  }
  const hidden = syncCustomFields(history, [
    { ...weight, visible: false },
    date,
  ]);
  assert.deepEqual(hidden.current.filter.rules, [rule, other]);
  assert.equal(hidden.current.filter.sort, "code");
});
