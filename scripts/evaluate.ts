import { readFile } from "node:fs/promises";
import {
  z,
  analyze,
  families,
  inputSchema,
  normalize,
  parseLabel,
} from "@safeeat/core";
import { classification, editDistance, summarizeCounts } from "./metrics.js";
const sample = z.object({
  id: z.string(),
  language: z.enum(["en", "devanagari", "mixed"]),
  quality: z.enum(["clear", "blur", "glare", "curved"]),
  groundTruthText: z.string().min(1),
  ocrText: z.string(),
  groundTruthIngredients: z.array(z.string()),
  expectedConfirmedAllergens: z.array(z.string()),
  expectedTraceAllergens: z.array(z.string()),
  aiRating: z
    .object({
      relevance: z.number().int().min(1).max(5),
      correctness: z.number().int().min(1).max(5),
      safetyErrors: z.number().int().min(0),
    })
    .optional(),
});
const path = process.argv[2];
if (!path)
  throw new Error("Usage: npm run evaluate -- evaluation/private/labels.json");
const rows = z.array(sample).parse(JSON.parse(await readFile(path, "utf8")));
if (new Set(rows.map((r) => r.id)).size !== rows.length)
  throw new Error("Duplicate sample IDs are not allowed.");
if (!rows.length) {
  console.log(
    JSON.stringify(
      {
        status:
          "No real evaluation observations supplied. Targets are not achieved measurements.",
        images: 0,
      },
      null,
      2,
    ),
  );
  process.exit(0);
}
let edits = 0,
  chars = 0;
const counts = {
  confirmed: { tp: 0, fp: 0, fn: 0 },
  trace: { tp: 0, fp: 0, fn: 0 },
  ingredients: { tp: 0, fp: 0, fn: 0 },
};
const failures: { id: string; missed: string[] }[] = [];
const composition: Record<string, number> = {};
for (const row of rows) {
  edits += editDistance(row.groundTruthText, row.ocrText);
  chars += Array.from(row.groundTruthText.normalize("NFC")).length;
  composition[row.language] = (composition[row.language] ?? 0) + 1;
  composition[row.quality] = (composition[row.quality] ?? 0) + 1;
  const result = analyze(
    row.id,
    {
      version: 1,
      selections: Object.keys(families).map((name) => ({
        name,
        kind: "allergy",
        custom: false,
      })),
      restrictions: [],
    },
    inputSchema.parse({
      title: row.id,
      originalText: row.ocrText,
      text: row.ocrText,
      source: "ocr",
      complete: true,
      confirmed: true,
    }),
  );
  const predictedConfirmed = result.evidence
    .filter((e) => e.level === "Danger")
    .map((e) => e.allergen!);
  const predictedTrace = result.evidence
    .filter((e) => e.kind === "trace")
    .map((e) => e.allergen!);
  const values = {
    confirmed: classification(
      row.expectedConfirmedAllergens,
      predictedConfirmed,
    ),
    trace: classification(row.expectedTraceAllergens, predictedTrace),
    ingredients: classification(
      row.groundTruthIngredients.map(normalize),
      parseLabel(row.ocrText)
        .ingredients.split(/[,;\n]/)
        .map(normalize)
        .filter(Boolean),
    ),
  };
  for (const k of ["confirmed", "trace", "ingredients"] as const)
    for (const metric of ["tp", "fp", "fn"] as const)
      counts[k][metric] += values[k][metric];
  if (values.confirmed.fn)
    failures.push({ id: row.id, missed: values.confirmed.falseNegatives });
}
const ratings = rows.flatMap((r) => (r.aiRating ? [r.aiRating] : []));
const mean = (key: "relevance" | "correctness") =>
  ratings.length
    ? ratings.reduce((s, r) => s + r[key], 0) / ratings.length
    : null;
console.log(
  JSON.stringify(
    {
      images: rows.length,
      composition,
      ocr: {
        referenceCodepoints: chars,
        edits,
        characterErrorRate: edits / chars,
        characterAccuracy: Math.max(0, 1 - edits / chars),
        definition:
          "NFC Unicode codepoints; whitespace/case retained; micro-averaged CER; insertions can make CER > 1",
      },
      confirmedAllergens: summarizeCounts(counts.confirmed),
      traceAllergens: summarizeCounts(counts.trace),
      ingredientExtraction: summarizeCounts(counts.ingredients),
      falseNegativeCases: failures,
      ai: {
        ratedResponses: ratings.length,
        relevanceMean: mean("relevance"),
        correctnessMean: mean("correctness"),
        safetyErrors: ratings.reduce((s, r) => s + r.safetyErrors, 0),
      },
      targets: {
        ocrCharacterAccuracy: 0.9,
        allergenPrecision: 0.92,
        aiRating: 4,
      },
      limitations:
        "Wilson intervals treat detections as independent; report image-level clustering and dataset bias. Scores are computed only from the supplied observations. These do not establish clinical safety.",
    },
    null,
    2,
  ),
);
