import { z } from "zod";
export { z };
import {
  families,
  ambiguous,
  DATASET_VERSION,
  RULE_VERSION,
  type Family,
} from "./dataset.ts";
export * from "./dataset.ts";
export const selectionSchema = z.object({
  name: z.string().trim().min(1).max(60),
  kind: z.enum(["allergy", "intolerance", "preference"]),
  custom: z.boolean().default(false),
});
export const profileSchema = z.object({
  version: z.number().int().min(1),
  selections: z.array(selectionSchema).max(40),
  restrictions: z
    .array(z.enum(["vegetarian", "vegan", "gluten_avoidance"]))
    .max(3),
});
export type Profile = z.infer<typeof profileSchema>;
export const nutrientSchema = z.object({
  name: z.string().max(60),
  value: z.number().finite().nonnegative(),
  unit: z.enum(["g", "mg", "kcal", "kJ"]),
  basis: z.enum(["100g", "100ml", "serving"]),
});
export const productSchema = z.object({
  id: z.string().max(100),
  name: z.string().max(300),
  brand: z.string().max(300),
  ingredients: z.string().max(20000),
  contains: z.string().max(4000),
  traces: z.string().max(4000),
  image: z.string().max(1000).optional(),
  quantity: z.string().max(100).optional(),
  language: z.string().max(20).optional(),
  fetchedAt: z.string(),
  source: z.literal("Open Food Facts"),
  cached: z.boolean(),
  nutrition: z.array(nutrientSchema).max(30),
});
export type Product = z.infer<typeof productSchema>;
export const inputSchema = z.object({
  title: z.string().trim().min(1).max(300),
  originalText: z.string().max(24000),
  text: z.string().max(24000),
  contains: z.string().max(4000).default(""),
  traces: z.string().max(4000).default(""),
  nutritionText: z.string().max(8000).default(""),
  source: z.enum(["manual", "ocr", "openfoodfacts"]),
  confirmed: z.boolean(),
  complete: z.boolean(),
  uncertain: z.boolean().default(false),
  conflict: z.boolean().default(false),
  product: productSchema.optional(),
  nutrition: z.array(nutrientSchema).max(30).default([]),
});
export type IngredientInput = z.infer<typeof inputSchema>;
export type Evidence = {
  level: "Danger" | "Caution";
  kind: string;
  allergen?: string;
  alias?: string;
  snippet: string;
  message: string;
};
export type Verdict = "Safe" | "Caution" | "Danger";
export type Analysis = {
  id: string;
  createdAt: string;
  profile: Profile;
  input: IngredientInput;
  verdict: Verdict;
  evidence: Evidence[];
  explanation: string;
  datasetVersion: string;
  ruleVersion: string;
};
export const normalize = (text: string) =>
  text
    .normalize("NFKC")
    .toLocaleLowerCase("en")
    .replace(/[\u200b-\u200d\ufeff]/g, "")
    .replace(/[_]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
export function includesTerm(text: string, term: string) {
  return new RegExp(
    `(^|[^\\p{L}\\p{M}\\p{N}])${escape(normalize(term))}(?=$|[^\\p{L}\\p{M}\\p{N}])`,
    "u",
  ).test(normalize(text));
}
export function parseLabel(raw: string) {
  const sections = { ingredients: "", contains: "", traces: "", nutrition: "" };
  // A heading changes the section until the next heading, even on the same line.
  const heading =
    /(?:ingredients?\s*:|सामग्री\s*:|घटक\s*:)|(may\s+contain(?:\s+traces\s+of)?\s*:?|traces\s+of\s*:?|(?:made|processed|manufactured)\s+in\s+(?:a\s+)?(?:facility|factory)[^.;\n]*|(?:made|processed|manufactured)\s+on\s+shared\s+equipment\s*:?|shared\s+equipment\s*:?)|(contains\s*:?|allergens?\s*:)|(nutrition(?:al)?(?:\s+(?:information|facts))?\s*:?)/giu;
  let key: keyof typeof sections = "ingredients",
    start = 0;
  for (const m of raw.matchAll(heading)) {
    sections[key] += " " + raw.slice(start, m.index);
    key = m[1]
      ? "traces"
      : m[2]
        ? "contains"
        : m[3]
          ? "nutrition"
          : "ingredients";
    // Keep shared-facility text itself: it can contain the named allergen.
    if (m[1] && /facility|factory/u.test(m[1])) sections.traces += " " + m[1];
    start = (m.index ?? 0) + m[0].length;
  }
  sections[key] += " " + raw.slice(start);
  return Object.fromEntries(
    Object.entries(sections).map(([k, v]) => [
      k,
      v.trim().replace(/^[.;\s]+|[.;\s]+$/g, ""),
    ]),
  ) as typeof sections;
}
function oneEdit(a: string, b: string) {
  if (Math.abs(a.length - b.length) > 1 || a === b) return false;
  const prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let diagonal = prev[0];
    prev[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const old = prev[j];
      prev[j] = Math.min(
        prev[j] + 1,
        prev[j - 1] + 1,
        diagonal + (a[i - 1] === b[j - 1] ? 0 : 1),
      );
      diagonal = old;
    }
  }
  return prev[b.length] === 1;
}
export function analyze(
  id: string,
  profile: Profile,
  input: IngredientInput,
  createdAt = new Date().toISOString(),
): Analysis {
  const parsed = parseLabel(input.text);
  const ingredients = parsed.ingredients,
    contains = [parsed.contains, input.contains].filter(Boolean).join("; "),
    traces = [parsed.traces, input.traces].filter(Boolean).join("; ");
  const evidence: Evidence[] = [];
  const caution = (
    kind: string,
    message: string,
    snippet = "",
    allergen?: string,
    alias?: string,
  ) =>
    evidence.push({
      level: "Caution",
      kind,
      message,
      snippet,
      allergen,
      alias,
    });
  if (!ingredients.trim() || !input.complete || !input.confirmed)
    caution(
      "incomplete",
      "A complete, readable ingredient list must be confirmed before assessment.",
    );
  if (input.uncertain)
    caution(
      "ocr",
      "Some label text is uncertain. Compare it with the package.",
    );
  if (input.conflict)
    caution(
      "conflict",
      "The package label differs from the saved product record. Verify the current package.",
    );
  if (
    input.product?.language &&
    !["en", "hi", "mr"].includes(input.product.language)
  )
    caution(
      "language",
      "This product record uses a language outside the initial English/Devanagari coverage. Verify a readable current label.",
    );
  if (ingredients.includes("\uFFFD") || !/[\p{L}]/u.test(ingredients))
    caution("unreadable", "Ingredient text is missing or unreadable.");
  if (!profile.selections.length && !profile.restrictions.length)
    caution(
      "profile",
      "No allergies or restrictions are selected. Review your profile.",
    );
  for (const selection of profile.selections) {
    const aliases = selection.custom
      ? [selection.name]
      : families[selection.name as Family];
    if (!aliases) {
      caution(
        "unsupported",
        "This selection has no curated rules.",
        selection.name,
        selection.name,
      );
      continue;
    }
    if (selection.custom)
      caution(
        "custom",
        "Custom items use exact text matching only; synonyms and derivatives are not verified.",
        selection.name,
        selection.name,
      );
    for (const [kind, text] of [
      ["ingredient", ingredients],
      ["contains", contains],
      ["trace", traces],
    ] as const) {
      for (const alias of aliases) {
        if (!includesTerm(text, alias)) continue;
        // Do not mistake a negative label claim for a positive ingredient declaration.
        const withoutClaims = text.replace(
          new RegExp(
            `(?:\\bno\\s+|\\bfree\\s+from\\s+)${escape(alias)}(?=$|[^\\p{L}\\p{M}])|${escape(alias)}[ -]free`,
            "giu",
          ),
          "",
        );
        if (!includesTerm(withoutClaims, alias)) {
          caution(
            "negative_claim",
            "A free-from claim is not sufficient evidence; verify the full label.",
            text,
            selection.name,
            alias,
          );
          continue;
        }
        const withoutPlantMilk =
          selection.name === "milk"
            ? withoutClaims.replace(
                /\b(?:coconut|almond|oat|soy|soya|rice|cashew)\s+milk\b/giu,
                "",
              )
            : withoutClaims;
        if (!includesTerm(withoutPlantMilk, alias)) {
          continue;
        }
        evidence.push({
          level:
            kind === "trace" || selection.kind !== "allergy"
              ? "Caution"
              : "Danger",
          kind,
          allergen: selection.name,
          alias,
          snippet: text,
          message:
            kind === "trace"
              ? `Possible cross-contact with ${selection.name}.`
              : `${alias} matches your ${selection.name} ${selection.kind}.`,
        });
      }
    }
    for (const [term, possible] of Object.entries(ambiguous))
      if (
        possible.includes(selection.name as Family) &&
        includesTerm(ingredients, term)
      )
        caution(
          "derivative",
          "Source of this ingredient needs verification.",
          term,
          selection.name,
        );
    const words =
      normalize(ingredients + " " + contains + " " + traces).match(
        /[\p{L}\p{M}\p{N}]+/gu,
      ) ?? [];
    for (const alias of aliases.filter(
      (a) => a.length >= 4 && !a.includes(" "),
    ))
      for (const word of words)
        if (oneEdit(word, normalize(alias)))
          caution(
            "suggestion",
            `Possible misspelling of ${alias}; not a confirmed match.`,
            word,
            selection.name,
            alias,
          );
  }
  const allText = ingredients + " " + contains;
  for (const restriction of profile.restrictions) {
    const animal = [
      "gelatin",
      "gelatine",
      "beef",
      "pork",
      "chicken",
      "lard",
      "meat",
      ...families.fish,
      ...families.crustacean,
    ];
    const terms =
      restriction === "gluten_avoidance"
        ? [...families.gluten]
        : restriction === "vegan"
          ? [
              ...animal,
              ...families.milk,
              ...families.egg,
              "honey",
              "shellac",
              "carmine",
            ]
          : animal;
    const matches = terms.filter((t) => includesTerm(allText, t));
    const traceMatches = terms.filter((t) => includesTerm(traces, t));
    if (traceMatches.length)
      caution(
        "diet_trace",
        `Cross-contact warnings may conflict with ${restriction.replace(/_/g, " ")}.`,
        traceMatches.join(", "),
      );
    if (matches.length)
      caution(
        "diet",
        `Label conflicts with ${restriction.replace(/_/g, " ")}.`,
        matches.join(", "),
      );
    if (
      /flavou?r|enzyme|emulsifier|e\s?\d{3}|rennet|oats|starch/iu.test(allText)
    )
      caution(
        "diet_uncertain",
        `Label information is insufficient to fully assess ${restriction.replace(/_/g, " ")}.`,
        allText,
      );
  }
  const unique = evidence.filter(
    (e, i, a) =>
      a.findIndex((x) => JSON.stringify(x) === JSON.stringify(e)) === i,
  );
  const verdict: Verdict = unique.some((e) => e.level === "Danger")
    ? "Danger"
    : unique.length
      ? "Caution"
      : "Safe";
  const explanation =
    verdict === "Safe"
      ? "No selected allergen detected in the available label information. This is not a guarantee of safety."
      : verdict === "Danger"
        ? "A confirmed label ingredient or declaration matches a selected allergy. Avoid this product and verify the current package."
        : "Information needs checking before you decide. Review the evidence and contact the manufacturer when uncertain.";
  return {
    id,
    createdAt,
    profile,
    input,
    verdict,
    evidence: unique,
    explanation,
    datasetVersion: DATASET_VERSION,
    ruleVersion: RULE_VERSION,
  };
}
export const emptyProfile: Profile = {
  version: 1,
  selections: [],
  restrictions: [],
};
