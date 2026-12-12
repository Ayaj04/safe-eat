import express from "express";
import helmet from "helmet";
import cors from "cors";
import { rateLimit } from "express-rate-limit";
import {
  randomBytes,
  scrypt as scryptCallback,
  timingSafeEqual,
} from "node:crypto";
import { promisify } from "node:util";
import { z, ZodError } from "zod";
import { analyze, inputSchema, profileSchema } from "@safeeat/core";
import { Store, HttpError, hash } from "./db.js";
import { Products, type OcrProvider, type ChatProvider } from "./providers.js";
const scrypt = promisify(scryptCallback);
async function passwordHash(password: string) {
  const salt = randomBytes(16).toString("hex");
  return (
    salt + ":" + ((await scrypt(password, salt, 64)) as Buffer).toString("hex")
  );
}
async function verifyPassword(password: string, stored: string) {
  const [salt, expected] = stored.split(":");
  return timingSafeEqual(
    (await scrypt(password, salt, 64)) as Buffer,
    Buffer.from(expected, "hex"),
  );
}
const credentials = z.object({
  email: z
    .string()
    .trim()
    .email()
    .max(254)
    .transform((s) => s.toLowerCase()),
  password: z.string().min(12).max(128),
});
const tokenSchema = z.object({ refreshToken: z.string().min(40).max(200) });
const idSchema = z.string().uuid();
export function createApp(deps: {
  store: Store;
  products: Products;
  ocr: OcrProvider;
  chat: ChatProvider;
  corsOrigin?: string;
  test?: boolean;
}) {
  const { store } = deps;
  const app = express();
  app.disable("x-powered-by");
  app.use(helmet());
  app.use(cors({ origin: deps.corsOrigin ?? false }));
  app.use(express.json({ limit: "8mb" }));
  const limit = (windowMs: number, max: number) =>
    rateLimit({
      windowMs,
      limit: deps.test ? 10000 : max,
      standardHeaders: "draft-7",
      legacyHeaders: false,
      message: {
        error: {
          code: "rate_limit",
          message: "Too many requests. Please wait and retry.",
        },
      },
    });
  app.use(limit(60000, 120));
  app.get("/health", async (_req, res) => {
    await store.db.query("SELECT 1");
    res.json({ status: "ok" });
  });
  const tokens = () => ({
    accessToken: randomBytes(32).toString("base64url"),
    refreshToken: randomBytes(48).toString("base64url"),
    expiresIn: 900,
  });
  app.use("/auth", limit(15 * 60000, 30));
  app.post("/auth/signup", async (req, res) => {
    const c = credentials.parse(req.body);
    try {
      const user = await store.createUser(
        c.email,
        await passwordHash(c.password),
      );
      const t = tokens();
      await store.session(user.id, t.accessToken, t.refreshToken);
      res
        .status(201)
        .json({ ...t, user, profile: await store.profile(user.id) });
    } catch (e: any) {
      if (e.code === "23505")
        throw new HttpError(
          409,
          "account_exists",
          "Unable to create this account. Try signing in.",
        );
      throw e;
    }
  });
  app.post("/auth/signin", async (req, res) => {
    const c = credentials.parse(req.body);
    const user = await store.userByEmail(c.email);
    if (!user || !(await verifyPassword(c.password, user.password_hash)))
      throw new HttpError(
        401,
        "invalid_credentials",
        "Email or password is incorrect.",
      );
    const t = tokens();
    await store.session(user.id, t.accessToken, t.refreshToken);
    res.json({
      ...t,
      user: { id: user.id, email: user.email },
      profile: await store.profile(user.id),
    });
  });
  app.post("/auth/refresh", async (req, res) => {
    const { refreshToken } = tokenSchema.parse(req.body),
      t = tokens();
    const id = await store.rotate(refreshToken, t.accessToken, t.refreshToken);
    res.json({ ...t, user: { id }, profile: await store.profile(id) });
  });
  app.post("/auth/signout", async (req, res) => {
    await store.logout(tokenSchema.parse(req.body).refreshToken);
    res.status(204).end();
  });
  app.use(async (req, res, next) => {
    const bearer = req.headers.authorization?.match(/^Bearer (\S+)$/)?.[1];
    const id = bearer && (await store.authenticate(bearer));
    if (!id)
      throw new HttpError(
        401,
        "session_expired",
        "Sign in again to use online services. Your offline cache is still available.",
      );
    res.locals.userId = id;
    next();
  });
  app.get("/me/profile", async (_req, res) =>
    res.json(await store.profile(res.locals.userId)),
  );
  app.put("/me/profile", async (req, res) =>
    res.json(
      await store.updateProfile(
        res.locals.userId,
        profileSchema.parse(req.body),
      ),
    ),
  );
  app.get("/products/search", limit(60000, 6), async (req, res) =>
    res.json({
      products: await deps.products.search(
        z.string().trim().min(2).max(100).parse(req.query.q),
      ),
    }),
  );
  app.post("/ocr/extract", limit(60000, 4), async (req, res) => {
    const { base64 } = z
      .object({
        base64: z
          .string()
          .max(7 * 1024 * 1024)
          .regex(/^[A-Za-z0-9+/]+={0,2}$/),
      })
      .parse(req.body);
    const bytes = Buffer.from(base64, "base64");
    if (bytes.length > 5 * 1024 * 1024)
      throw new HttpError(
        413,
        "image_too_large",
        "Image must be smaller than 5 MB.",
      );
    const jpeg = bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255,
      png = bytes
        .subarray(0, 8)
        .equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
    if (!jpeg && !png)
      throw new HttpError(
        415,
        "invalid_image",
        "Use a JPEG or PNG food-label image.",
      );
    res.json(await deps.ocr.extract(base64));
  });
  app.post("/analyses", async (req, res) => {
    const body = z
      .object({
        id: idSchema,
        createdAt: z.string().datetime(),
        profile: profileSchema,
        input: inputSchema,
      })
      .parse(req.body);
    if (new Date(body.createdAt).getTime() > Date.now() + 300000)
      throw new HttpError(
        400,
        "invalid_time",
        "Analysis timestamp is in the future.",
      );
    const result = analyze(body.id, body.profile, body.input, body.createdAt);
    let saved;
    try {
      saved = await store.saveAnalysis(
        res.locals.userId,
        result,
        hash(JSON.stringify(body)),
      );
    } catch (e: any) {
      if (e.code !== "23505") throw e;
      saved = await store.saveAnalysis(
        res.locals.userId,
        result,
        hash(JSON.stringify(body)),
      );
    }
    res.status(201).json(saved);
  });
  app.get("/history", async (_req, res) =>
    res.json({ analyses: await store.history(res.locals.userId) }),
  );
  app.get("/analyses/:id", async (req, res) =>
    res.json(
      await store.analysis(res.locals.userId, idSchema.parse(req.params.id)),
    ),
  );
  app.delete("/analyses/:id", async (req, res) => {
    await store.deleteAnalysis(
      res.locals.userId,
      idSchema.parse(req.params.id),
    );
    res.status(204).end();
  });
  app.get("/analyses/:id/chat", async (req, res) =>
    res.json({
      messages: await store.messages(
        res.locals.userId,
        idSchema.parse(req.params.id),
      ),
    }),
  );
  app.delete("/analyses/:id/chat", async (req, res) => {
    await store.analysis(res.locals.userId, idSchema.parse(req.params.id));
    await store.deleteMessages(res.locals.userId, req.params.id as string);
    res.status(204).end();
  });
  app.post("/analyses/:id/chat", limit(60000, 6), async (req, res) => {
    const { question, consent } = z
      .object({
        question: z.string().trim().min(1).max(1000),
        consent: z.literal(true),
      })
      .parse(req.body);
    void consent;
    const id = idSchema.parse(req.params.id),
      a = await store.analysis(res.locals.userId, id);
    const history = await store.messages(res.locals.userId, id);
    if (history.length >= 40)
      throw new HttpError(
        429,
        "chat_limit",
        "This analysis has reached its 20-question limit. Delete the conversation to start again.",
      );
    const answer = await deps.chat.reply(a, question);
    await store.addMessages(
      res.locals.userId,
      id,
      question,
      answer.text,
      answer.source,
    );
    res.json(answer);
  });
  app.delete("/account", async (req, res) => {
    z.object({ confirmation: z.literal("DELETE") }).parse(req.body);
    await store.deleteUser(res.locals.userId);
    res.status(204).end();
  });
  app.use((_req, _res, next) =>
    next(new HttpError(404, "not_found", "Endpoint not found.")),
  );
  app.use(
    (
      err: any,
      _req: express.Request,
      res: express.Response,
      _next: express.NextFunction,
    ) => {
      const status =
        err instanceof ZodError
          ? 400
          : err instanceof HttpError
            ? err.status
            : err.type === "entity.too.large"
              ? 413
              : err.type === "entity.parse.failed"
                ? 400
                : 500;
      if (status === 500) console.error("Request failed", err.code ?? err.name); // No bodies, tokens, profiles or provider secrets.
      res
        .status(status)
        .json({
          error: {
            code:
              err instanceof ZodError
                ? "validation"
                : err instanceof HttpError
                  ? err.code
                  : "request_failed",
            message:
              err instanceof ZodError
                ? "Check the supplied fields."
                : err instanceof HttpError
                  ? err.message
                  : status === 413
                    ? "Request too large."
                    : "The request could not be completed.",
          },
        });
    },
  );
  return app;
}
