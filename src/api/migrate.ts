import { readFile } from "node:fs/promises";
import { postgres } from "./db.js";
const db = postgres(process.env.DATABASE_URL ?? "");
try {
  await db.query(
    "CREATE TABLE IF NOT EXISTS schema_migrations (version text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now())",
  );
  const applied = await db.query(
    "SELECT version FROM schema_migrations WHERE version=$1",
    ["001"],
  );
  if (!applied.rows.length)
    await db.transaction(async (tx) => {
      await tx.query(
        await readFile(
          new URL("./migrations/001_initial.sql", import.meta.url),
          "utf8",
        ),
      );
    });
  console.log("Schema 001 is ready.");
} finally {
  await db.close();
}
