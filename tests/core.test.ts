import { test } from "node:test";
import assert from "node:assert/strict";
import {
  analyze,
  inputSchema,
  normalize,
  parseLabel,
  type Profile,
} from "@safeeat/core";
const profile: Profile = {
  version: 1,
  selections: [{ name: "milk", kind: "allergy", custom: false }],
  restrictions: [],
};
const input = (text: string, extra: Record<string, unknown> = {}) =>
  inputSchema.parse({
    title: "Test label",
    originalText: text,
    text,
    source: "manual",
    confirmed: true,
    complete: true,
    ...extra,
  });
const check = (
  text: string,
  extra: Record<string, unknown> = {},
  p = profile,
) => analyze("123", p, input(text, extra), "2026-12-12T00:00:00.000Z");
test("Unicode normalization preserves Devanagari and normalizes fullwidth Latin", () => {
  assert.equal(normalize("  ＭＩＬＫ  "), "milk");
  assert.equal(normalize("दूध"), "दूध");
});
test("confirmed derivative produces Danger with evidence", () => {
  const r = check("rice, whey powder");
  assert.equal(r.verdict, "Danger");
  assert.ok(
    r.evidence.some((e) => e.alias === "whey" && e.kind === "ingredient"),
  );
});
test("Contains declaration is independent from ingredients", () => {
  const r = check("Ingredients: rice. Contains: milk.");
  assert.equal(r.verdict, "Danger");
  assert.equal(r.evidence[0].kind, "contains");
});
test("trace warning is Caution, not confirmed ingredient", () => {
  const r = check("Ingredients: rice. May contain: milk.");
  assert.equal(r.verdict, "Caution");
  assert.equal(r.evidence[0].kind, "trace");
});
test("shared facility warning remains trace evidence", () =>
  assert.equal(
    check("Ingredients: rice. Made in a facility that processes milk.").verdict,
    "Caution",
  ));
test("strongest risk wins over traces and missing data", () =>
  assert.equal(
    check("milk. May contain milk.", { complete: false }).verdict,
    "Danger",
  ));
test("one-edit fuzzy suggestion cannot become Danger", () => {
  const r = check("rice, milkk");
  assert.equal(r.verdict, "Caution");
  assert.ok(r.evidence.some((e) => e.kind === "suggestion"));
});
test("ambiguous OCR cannot produce Safe", () =>
  assert.equal(check("rice", { uncertain: true }).verdict, "Caution"));
test("Hindi milk synonym is confirmed evidence", () =>
  assert.equal(check("सामग्री: चावल, दूध").verdict, "Danger"));
test("Marathi peanut synonym is confirmed evidence", () =>
  assert.equal(
    check(
      "शेंगदाणे",
      {},
      {
        ...profile,
        selections: [{ name: "peanut", kind: "allergy", custom: false }],
      },
    ).verdict,
    "Danger",
  ));
test("rare ingredient is not automatically harmful", () =>
  assert.equal(check("rice, dragon fruit, agar").verdict, "Safe"));
test("blank/missing and unreviewed data yield Caution", () => {
  assert.equal(check("").verdict, "Caution");
  assert.equal(check("rice", { confirmed: false }).verdict, "Caution");
  assert.equal(check("rice", { complete: false }).verdict, "Caution");
});
test("profile edits change assessment and retain snapshots", () => {
  const old = check("milk");
  const next = check(
    "milk",
    {},
    {
      ...profile,
      version: 2,
      selections: [{ name: "peanut", kind: "allergy", custom: false }],
    },
  );
  assert.equal(old.verdict, "Danger");
  assert.equal(next.verdict, "Safe");
  assert.equal(old.profile.version, 1);
});
test("nutrition never weakens allergy verdict", () =>
  assert.equal(
    check("milk", {
      nutrition: [{ name: "Sugars", value: 0, unit: "g", basis: "100g" }],
    }).verdict,
    "Danger",
  ));
test("intolerance and dietary preference yield Caution", () => {
  for (const kind of ["intolerance", "preference"] as const)
    assert.equal(
      check(
        "milk",
        {},
        { ...profile, selections: [{ name: "milk", kind, custom: false }] },
      ).verdict,
      "Caution",
    );
});
test("vegan conflict is dietary Caution", () =>
  assert.equal(
    check("honey", {}, { ...profile, selections: [], restrictions: ["vegan"] })
      .verdict,
    "Caution",
  ));
test("custom exact matches carry incomplete-mapping warning", () => {
  const r = check(
    "kiwi",
    {},
    {
      ...profile,
      selections: [{ name: "kiwi", kind: "allergy", custom: true }],
    },
  );
  assert.equal(r.verdict, "Danger");
  assert.ok(r.evidence.some((e) => e.kind === "custom"));
});
test("negative claim cannot hide a positive ingredient", () =>
  assert.equal(
    check("milk-free claim; Ingredients: rice, milk").verdict,
    "Danger",
  ));
test("negative claim alone is not confirmed allergen", () =>
  assert.equal(check("rice, milk-free").verdict, "Caution"));
test("coconut milk is not dairy milk", () =>
  assert.equal(check("coconut milk, rice").verdict, "Safe"));
test("coconut milk does not hide separately declared dairy", () =>
  assert.equal(check("coconut milk, milk powder").verdict, "Danger"));
test("substring matching does not flag nutmeg as nut", () =>
  assert.equal(
    check(
      "nutmeg",
      {},
      {
        ...profile,
        selections: [{ name: "tree_nut", kind: "allergy", custom: false }],
      },
    ).verdict,
    "Safe",
  ));
test("OCR label sections remain separate", () => {
  assert.deepEqual(
    parseLabel(
      "Ingredients: rice. Contains: milk. May contain: soy. Nutrition: fat 2 g",
    ),
    {
      ingredients: "rice",
      contains: "milk",
      traces: "soy",
      nutrition: "fat 2 g",
    },
  );
});
test("source conflict takes precedence over no match", () =>
  assert.equal(check("rice", { conflict: true }).verdict, "Caution"));
export { profile, input };
test("gluten avoidance considers trace warnings", () =>
  assert.equal(
    check(
      "rice. May contain wheat.",
      {},
      { ...profile, selections: [], restrictions: ["gluten_avoidance"] },
    ).verdict,
    "Caution",
  ));
test("unreadable text cannot produce Safe", () =>
  assert.equal(check("1234 ???").verdict, "Caution"));
