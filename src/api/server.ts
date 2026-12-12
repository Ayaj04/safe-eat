import { postgres, Store } from "./db.js";
import { createApp } from "./app.js";
import { Products, Vision, Claude } from "./providers.js";
import { fixtureChat, fixtureOcr } from "./fixtures.js";
if (!process.env.DATABASE_URL)
  throw new Error("DATABASE_URL is required. Copy .env.example to .env.");
const fixture = process.env.PROVIDER_MODE === "fixture";
if (fixture && process.env.NODE_ENV === "production")
  throw new Error("Fixture mode is forbidden in production.");
const db = postgres(process.env.DATABASE_URL);
const app = createApp({
  store: new Store(db),
  products: new Products(process.env.OFF_USER_AGENT ?? ""),
  ocr: fixture ? fixtureOcr : new Vision(),
  chat: fixture
    ? fixtureChat
    : new Claude(
        process.env.ANTHROPIC_API_KEY ?? "",
        process.env.ANTHROPIC_MODEL ?? "",
      ),
  corsOrigin: process.env.CORS_ORIGIN,
});
const server = app.listen(
  Number(process.env.PORT ?? 4000),
  process.env.HOST ?? "127.0.0.1",
  () =>
    console.log(
      `SafeEat API ready; providers=${fixture ? "SYNTHETIC FIXTURE" : "live"}`,
    ),
);
for (const signal of ["SIGINT", "SIGTERM"])
  process.on(signal, () =>
    server.close(() => {
      void db.close().then(() => process.exit(0));
    }),
  );
