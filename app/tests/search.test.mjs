import assert from "node:assert/strict";
import test from "node:test";
import { setLanguage } from "../src/i18n.ts";
import {
  acceptSearch,
  acquisitionKind,
  acquisitionKinds,
  canRank,
  conditions,
  editRule,
  mergeRules,
  parseSearch,
  removeLast,
  searchFieldLabel,
} from "../src/search.ts";

const text = (value, exclude = false) => ({ field: "text", value, exclude });

test("translated acquisition labels leave stored rules and search text unchanged", (context) => {
  context.after(() => setLanguage("de"));
  const search = {
    q: "Kauf",
    rules: [{ field: "kind", value: "Tausch", exclude: false }],
  };
  const original = conditions(search);
  setLanguage("en");
  assert.equal(searchFieldLabel("place"), "Locality");
  assert.equal(searchFieldLabel("form"), "Habit");
  assert.deepEqual(acquisitionKinds.map(acquisitionKind), [
    "Self-collected",
    "Purchase",
    "Trade",
  ]);
  assert.equal(acquisitionKind(""), "");
  assert.equal(acquisitionKind("Other"), "Other");
  assert.deepEqual(conditions(search), original);
  assert.equal(original.rules[0].value, "Tausch");
  setLanguage("de");
  assert.deepEqual(acquisitionKinds.map(acquisitionKind), [
    "Eigenfund",
    "Kauf",
    "Tausch",
  ]);
  assert.equal(searchFieldLabel("form"), "Ausprägung");
  assert.deepEqual(conditions(search), original);
});

test("plain search keeps separate required words and intact quoted phrases", () => {
  assert.deepEqual(parseSearch('  Silber Gold "Grube Clara"  '), {
    plain: 'Silber Gold "Grube Clara"',
    required: ["Silber", "Gold", "Grube Clara"],
    rules: [],
    pending: null,
    start: -1,
    value: "Silber Gold Grube Clara",
  });
  assert.deepEqual(parseSearch("   "), {
    plain: "",
    required: [],
    rules: [],
    pending: null,
    start: -1,
    value: "",
  });
});

test("signed values end at the next operator and preserve short alternatives", () => {
  const query = '  Harz "St. Andreasberg" +Ag + Gold - Rhein Main ';
  assert.deepEqual(parseSearch(query), {
    plain: 'Harz "St. Andreasberg"',
    required: ["Harz", "St. Andreasberg"],
    rules: [text("Ag"), text("Gold"), text("Rhein Main", true)],
    pending: null,
    start: query.indexOf("-"),
    value: "Rhein Main",
  });
  assert.deepEqual(parseSearch("-Rhein\t− Main").rules, [
    text("Rhein", true),
    text("Main", true),
  ]);
});

test("signs inside codes and quotes remain literal, including during input", () => {
  const prefix = 'Hst-Ag-5 C- 01.2023 Fe3+ "Hst-Ag-5 -1-1"';
  assert.deepEqual(parseSearch(prefix).required, [
    "Hst-Ag-5",
    "C-",
    "01.2023",
    "Fe3+",
    "Hst-Ag-5 -1-1",
  ]);
  for (const suffix of ['+"A - B + C"', '+ "A - B + C']) {
    const parsed = parseSearch(prefix + " " + suffix);
    assert.equal(parsed.start, prefix.length + 1);
    assert.equal(parsed.plain, prefix);
    assert.deepEqual(parsed.rules, [text("A - B + C")]);
  }
});

test("a bare operator selects a mode without sending an empty text rule", () => {
  for (const sign of ["+", "-", "−"]) {
    const query = "Harz +Silber " + sign + "  ";
    const parsed = parseSearch(query);
    assert.equal(parsed.start, query.lastIndexOf(sign));
    assert.equal(parsed.pending, sign === "+" ? "+" : "-");
    assert.equal(parsed.value, "");
    assert.deepEqual(parsed.required, ["Harz"]);
    assert.deepEqual(parsed.rules, [text("Silber")]);
  }
  assert.deepEqual(parseSearch('+ - + "" -Quarz').rules, [text("Quarz", true)]);
});

test("the last sign wins within each field, retaining missing field values", () => {
  const mineral = { field: "mineral", value: "Silber", exclude: false };
  const place = { field: "place", value: "12", exclude: false };
  const missing = { field: "country", value: "", exclude: true };
  const old = [text("Silber"), mineral, place, missing];
  const parsed = parseSearch("+silber +Gold -SILBER");
  assert.deepEqual(parsed.rules, [text("Gold"), text("SILBER", true)]);
  assert.deepEqual(mergeRules(old, parsed.rules), [
    mineral,
    place,
    missing,
    text("Gold"),
    text("SILBER", true),
  ]);
  assert.deepEqual(old, [text("Silber"), mineral, place, missing]);
  const lower = { ...mineral, value: "silber" };
  const excluded = { ...mineral, exclude: true };
  assert.deepEqual(mergeRules([mineral], [lower, excluded]), [lower, excluded]);
});

test("preview and committed chips yield the same conditions", () => {
  const draft = {
    q: 'Harz "Grube Clara" +Ag +Silber -Quarz',
    rules: [text("Quarz"), text("Ag", true)],
  };
  const committed = acceptSearch(draft);
  assert.deepEqual(conditions(committed), conditions(draft));
  assert.deepEqual(committed, {
    q: 'Harz "Grube Clara"',
    rules: [text("Ag"), text("Silber"), text("Quarz", true)],
  });
});

test("suggestions replace just the active value and retain previous filters", () => {
  const country = { field: "country", value: "Deutschland", exclude: true };
  const gold = { field: "mineral", value: "Gold", exclude: false };
  const typed = { q: "Harz +Silber +Go", rules: [country] };
  assert.deepEqual(acceptSearch(typed, gold), {
    q: "Harz",
    rules: [country, text("Silber"), gold],
  });
  assert.deepEqual(acceptSearch({ q: "Go", rules: [country] }, gold), {
    q: "",
    rules: [country, gold],
  });
  const direct = { q: "+ Silber + Gold - Quarz", rules: [] };
  const clicked = [text("Silber"), text("Gold"), text("Quarz", true)].reduce(
    (search, rule) => acceptSearch({ ...search, q: rule.value }, rule),
    { q: "", rules: [] },
  );
  assert.deepEqual(acceptSearch(direct), clicked);
});

test("only positive full-text terms offer relevance order", () => {
  const rules = [{ field: "place", value: "42", exclude: false }];
  for (const q of ["", "-", "-Quarz", "-Quarz +"]) {
    assert.equal(canRank(conditions({ q, rules })), false);
  }
  for (const q of ["Harz", "+Quarz", "Harz -Quarz", "+Ag +"]) {
    assert.equal(canRank(conditions({ q, rules })), true);
  }
});

test("removing the last filter honors the order of pending and confirmed changes", () => {
  const search = { q: "Harz +Gold -Quarz", rules: [text("Silber")] };
  const withoutLast = removeLast(search);
  assert.deepEqual(withoutLast, {
    q: "Harz",
    rules: [...search.rules, text("Gold")],
  });
  assert.deepEqual(acceptSearch(withoutLast), removeLast(acceptSearch(search)));
  assert.deepEqual(removeLast({ q: "Harz", rules: search.rules }), {
    q: "Harz",
    rules: [],
  });
});

test("a later menu choice overrides pending input, preserving plain search and unrelated terms", () => {
  const search = { q: "Harz +Silber +Gold", rules: [] };
  const updated = editRule(search, undefined, text("silber", true));
  assert.deepEqual(updated, {
    q: "Harz",
    rules: [text("Gold"), text("silber", true)],
  });
  assert.deepEqual(removeLast(updated), { q: "Harz", rules: [text("Gold")] });
  assert.deepEqual(
    editRule({ q: "-SILBER", rules: [text("Silber")] }, text("Silber")),
    { q: "", rules: [] },
  );
  assert.deepEqual(removeLast({ q: "Harz -", rules: [text("Gold")] }), {
    q: "Harz",
    rules: [],
  });
});
