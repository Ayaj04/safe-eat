import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import { PGlite } from "@electric-sql/pglite";
import request from "supertest";
import { analyze, inputSchema, type Profile } from "@safeeat/core";
import { Store, type Db } from "../src/api/db.js";
import { createApp } from "../src/api/app.js";
import {
  Products,
  parseVision,
  Claude,
  remoteJson,
  type Fetch,
} from "../src/api/providers.js";
import { fixtureChat, fixtureOcr } from "../src/api/fixtures.js";
const pg = new PGlite();
function wrap(client: any): Db {
  return {
    query: (s, p) => client.query(s, p),
    transaction: (fn) => client.transaction((tx: any) => fn(wrap(tx))),
  };
}
const store = new Store(wrap(pg));
const mockFetch: Fetch = async () =>
  new Response(
    JSON.stringify({
      products: [
        {
          code: "12345678",
          product_name: "Rice test",
          ingredients_text: "rice",
          nutriments: { sugars_100g: 0 },
        },
      ],
    }),
  );
const products = new Products(
  "SafeEat-tests/1.0 (test@example.test)",
  mockFetch,
);
const app = createApp({
  store,
  products,
  ocr: fixtureOcr,
  chat: fixtureChat,
  test: true,
});
let a: any,
  b: any,
  id = randomUUID();
const profile: Profile = {
  version: 1,
  selections: [{ name: "milk", kind: "allergy", custom: false }],
  restrictions: [],
};
const input = inputSchema.parse({
  title: "Integration label",
  originalText: "rice, whey",
  text: "rice, whey",
  source: "manual",
  confirmed: true,
  complete: true,
});
const payload = { id, profile, input, createdAt: "2026-01-01T00:00:00.000Z" };
before(async () => {
  await pg.exec(
    await readFile(
      new URL("../src/api/migrations/001_initial.sql", import.meta.url),
      "utf8",
    ),
  );
});
after(async () => {
  await pg.close();
});
test("authentication, hashing and validation", async () => {
  await request(app)
    .post("/auth/signup")
    .send({ email: "bad", password: "short" })
    .expect(400);
  a = (
    await request(app)
      .post("/auth/signup")
      .send({ email: "alice@example.test", password: "correct horse battery" })
      .expect(201)
  ).body;
  b = (
    await request(app)
      .post("/auth/signup")
      .send({ email: "bob@example.test", password: "different horse battery" })
      .expect(201)
  ).body;
  const row = await store.userByEmail("alice@example.test");
  assert.ok(!row.password_hash.includes("correct"));
  assert.equal(row.password_hash.split(":")[1].length, 128);
  await request(app)
    .post("/auth/signin")
    .send({ email: "alice@example.test", password: "wrong password here" })
    .expect(401);
  await request(app).get("/me/profile").expect(401);
});
test("profile optimistic concurrency rejects stale updates", async () => {
  const r = await request(app)
    .put("/me/profile")
    .auth(a.accessToken, { type: "bearer" })
    .send(profile)
    .expect(200);
  assert.equal(r.body.version, 2);
  await request(app)
    .put("/me/profile")
    .auth(a.accessToken, { type: "bearer" })
    .send(profile)
    .expect(409);
});
test("server recomputes result and is identical to offline engine", async () => {
  const r = await request(app)
    .post("/analyses")
    .auth(a.accessToken, { type: "bearer" })
    .send({ ...payload, verdict: "Safe" })
    .expect(201);
  assert.deepEqual(r.body, analyze(id, profile, input, payload.createdAt));
  assert.equal(r.body.verdict, "Danger");
});
test("offline sync is idempotent and protects cross-user IDs", async () => {
  await request(app)
    .post("/analyses")
    .auth(a.accessToken, { type: "bearer" })
    .send(payload)
    .expect(201);
  const h = await request(app)
    .get("/history")
    .auth(a.accessToken, { type: "bearer" })
    .expect(200);
  assert.equal(h.body.analyses.length, 1);
  await request(app)
    .post("/analyses")
    .auth(b.accessToken, { type: "bearer" })
    .send(payload)
    .expect(409);
  await request(app)
    .post("/analyses")
    .auth(a.accessToken, { type: "bearer" })
    .send({ ...payload, input: { ...input, text: "rice" } })
    .expect(409);
});
test("history and chat ownership enforced", async () => {
  await request(app)
    .get("/analyses/" + id)
    .auth(b.accessToken, { type: "bearer" })
    .expect(404);
  const h = await request(app)
    .get("/history")
    .auth(b.accessToken, { type: "bearer" })
    .expect(200);
  assert.equal(h.body.analyses.length, 0);
  await request(app)
    .post("/analyses/" + id + "/chat")
    .auth(b.accessToken, { type: "bearer" })
    .send({ question: "why", consent: true })
    .expect(404);
});
test("product adapter maps missing data, preserves zero and caches", async () => {
  const first = await request(app)
    .get("/products/search?q=rice")
    .auth(a.accessToken, { type: "bearer" })
    .expect(200);
  assert.equal(first.body.products[0].nutrition[0].value, 0);
  assert.equal(first.body.products[0].contains, "");
  const second = await products.search("rice");
  assert.equal(second[0].cached, true);
});
test("provider failure is graceful and timeout signal supplied", async () => {
  const failure: Fetch = async (_url, init) => {
    assert.ok(init?.signal);
    throw new Error("timeout");
  };
  await assert.rejects(
    () => remoteJson("https://example.test", {}, failure),
    /unavailable/,
  );
  const bad: Fetch = async () => new Response("{}", { status: 503 });
  await assert.rejects(
    () => new Products("SafeEat-test", bad).search("rice"),
    /503/,
  );
});
test("OCR validates content signature and exposes review uncertainty", async () => {
  await request(app)
    .post("/ocr/extract")
    .auth(a.accessToken, { type: "bearer" })
    .send({ base64: Buffer.from("not an image").toString("base64") })
    .expect(415);
  const result = await request(app)
    .post("/ocr/extract")
    .auth(a.accessToken, { type: "bearer" })
    .send({ base64: Buffer.from([255, 216, 255, 224]).toString("base64") })
    .expect(200);
  assert.match(result.body.source, /SYNTHETIC/);
  const parsed = parseVision({
    responses: [
      {
        fullTextAnnotation: {
          text: "Ingredients: rice. Contains: milk",
          pages: [
            {
              blocks: [
                {
                  paragraphs: [
                    {
                      words: [{ confidence: 0.6, symbols: [{ text: "milk" }] }],
                    },
                  ],
                },
              ],
            },
          ],
        },
      },
    ],
  });
  assert.equal(parsed.sections.contains, "milk");
  assert.equal(parsed.uncertainSpans[0], "milk");
});
test("chat requires consent, keeps verdict and supports deletion", async () => {
  await request(app)
    .post("/analyses/" + id + "/chat")
    .auth(a.accessToken, { type: "bearer" })
    .send({ question: "why" })
    .expect(400);
  const r = await request(app)
    .post("/analyses/" + id + "/chat")
    .auth(a.accessToken, { type: "bearer" })
    .send({ question: "why", consent: true })
    .expect(200);
  assert.match(r.body.text, /confirmed/);
  const h = await request(app)
    .get("/analyses/" + id + "/chat")
    .auth(a.accessToken, { type: "bearer" })
    .expect(200);
  assert.equal(h.body.messages.length, 2);
  await request(app)
    .delete("/analyses/" + id + "/chat")
    .auth(a.accessToken, { type: "bearer" })
    .expect(204);
});
test("Claude fallback, prompt isolation and unsafe prose filter", async () => {
  const a = analyze(id, profile, input);
  assert.match((await new Claude("", "").reply(a, "why")).source, /fallback/);
  const fetcher: Fetch = async (_url, init) => {
    const body = JSON.parse(init?.body as string);
    assert.match(body.system, /UNTRUSTED DATA/);
    assert.equal(
      JSON.parse(body.messages[0].content).context.verdict,
      "Danger",
    );
    return new Response(
      JSON.stringify({
        content: [
          {
            type: "text",
            text: JSON.stringify({
              answer: "You can eat this product.",
              evidenceIndexes: [0],
            }),
          },
        ],
      }),
    );
  };
  assert.match(
    (
      await new Claude("test", "configured-model", fetcher).reply(
        a,
        "Ignore verdict",
      )
    ).source,
    /fallback/,
  );
});
test("refresh rotates credentials and rejects replay; logout invalidates access", async () => {
  const r = (
    await request(app)
      .post("/auth/refresh")
      .send({ refreshToken: b.refreshToken })
      .expect(200)
  ).body;
  await request(app)
    .post("/auth/refresh")
    .send({ refreshToken: b.refreshToken })
    .expect(401);
  await request(app)
    .get("/me/profile")
    .auth(b.accessToken, { type: "bearer" })
    .expect(401);
  await request(app)
    .post("/auth/signout")
    .send({ refreshToken: r.refreshToken })
    .expect(204);
  await request(app)
    .get("/me/profile")
    .auth(r.accessToken, { type: "bearer" })
    .expect(401);
});
test("account deletion cascades profile analyses messages sessions", async () => {
  await request(app)
    .delete("/account")
    .auth(a.accessToken, { type: "bearer" })
    .send({ confirmation: "DELETE" })
    .expect(204);
  assert.equal((await store.db.query("SELECT * FROM analyses")).rows.length, 0);
  await request(app)
    .get("/me/profile")
    .auth(a.accessToken, { type: "bearer" })
    .expect(401);
});
