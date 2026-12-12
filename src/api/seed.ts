import { postgres } from "./db.js";
import { families, ambiguous, DATASET_VERSION } from "@safeeat/core";
const db = postgres(process.env.DATABASE_URL ?? "");
try {
  await db.query(
    "INSERT INTO ingredient_rules(version,data) VALUES ($1,$2) ON CONFLICT (version) DO NOTHING",
    [DATASET_VERSION, { families, ambiguous }],
  );
  console.log("Curated rule version seeded:", DATASET_VERSION);
} finally {
  await db.close();
}
