// Local development only. Real PostgreSQL engine in WASM, synthetic external data.
import { PGlite } from "@electric-sql/pglite";
import { readFile } from "node:fs/promises";
import { createApp } from "../src/api/app.js";
import { Store, type Db } from "../src/api/db.js";
import { Products, type Fetch } from "../src/api/providers.js";
import { fixtureOcr, fixtureChat } from "../src/api/fixtures.js";
if (process.env.NODE_ENV === "production")
  throw new Error("Development fixtures cannot run in production.");
const pg = new PGlite();
await pg.exec(
  await readFile(
    new URL("../src/api/migrations/001_initial.sql", import.meta.url),
    "utf8",
  ),
);
function wrap(client: any): Db {
  return {
    query: (s, p) => client.query(s, p),
    transaction: (fn) => client.transaction((tx: any) => fn(wrap(tx))),
  };
}
const fetcher: Fetch = async () =>
  new Response(
    JSON.stringify({
      products: [
        {
          code: "0000000000000",
          product_name: "SYNTHETIC TEST · Rice & whey biscuits",
          brands: "Development fixture",
          ingredients_text: "rice flour, whey powder, sugar",
          allergens: "milk",
          traces: "peanuts",
          nutriments: { sugars_100g: 8, proteins_100g: 4 },
        },
      ],
    }),
  );
const app = createApp({
  store: new Store(wrap(pg)),
  products: new Products("SafeEat-fixtures/1.0", fetcher),
  ocr: fixtureOcr,
  chat: fixtureChat,
  corsOrigin: "http://localhost:8081",
  test: process.env.FIXTURE_HOST ? false : true,
});
const host = process.env.FIXTURE_HOST || "127.0.0.1";
const server = app.listen(4000, host, () =>
  console.log(
    `SYNTHETIC FIXTURE API on http://${host}:4000. Memory database resets on restart. No live cloud integrations.`,
  ),
);
for (const signal of ["SIGINT", "SIGTERM"])
  process.on(signal, () =>
    server.close(() => void pg.close().then(() => process.exit(0))),
  );
