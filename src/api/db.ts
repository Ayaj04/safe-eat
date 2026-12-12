import pg from "pg";
import { randomUUID, createHash } from "node:crypto";
import { emptyProfile, type Profile, type Analysis } from "@safeeat/core";
export interface Db {
  query(sql: string, params?: any[]): Promise<{ rows: any[] }>;
  transaction<T>(fn: (db: Db) => Promise<T>): Promise<T>;
}
export function postgres(url: string): Db & { close: () => Promise<void> } {
  const pool = new pg.Pool({
    connectionString: url,
    max: 10,
    connectionTimeoutMillis: 5000,
    statement_timeout: 10000,
  });
  const wrap = (client: pg.Pool | pg.PoolClient): Db => ({
    query: (s, p) => client.query(s, p),
    transaction: async (fn) => {
      const c = await pool.connect();
      try {
        await c.query("BEGIN");
        const result = await fn(wrap(c));
        await c.query("COMMIT");
        return result;
      } catch (e) {
        await c.query("ROLLBACK");
        throw e;
      } finally {
        c.release();
      }
    },
  });
  return { ...wrap(pool), close: () => pool.end() };
}
export class HttpError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
  ) {
    super(message);
  }
}
export const hash = (value: string) =>
  createHash("sha256").update(value).digest("hex");
export class Store {
  constructor(public db: Db) {}
  async createUser(email: string, passwordHash: string) {
    return this.db.transaction(async (db) => {
      const id = randomUUID();
      await db.query(
        "INSERT INTO users(id,email,password_hash) VALUES ($1,$2,$3)",
        [id, email, passwordHash],
      );
      await db.query(
        "INSERT INTO profiles(user_id,version,data) VALUES ($1,1,$2)",
        [id, emptyProfile],
      );
      return { id, email };
    });
  }
  async userByEmail(email: string) {
    return (await this.db.query("SELECT * FROM users WHERE email=$1", [email]))
      .rows[0];
  }
  async profile(userId: string): Promise<Profile> {
    const row = (
      await this.db.query("SELECT data FROM profiles WHERE user_id=$1", [
        userId,
      ])
    ).rows[0];
    if (!row) throw new HttpError(401, "session_expired", "Sign in again.");
    return row.data;
  }
  async updateProfile(userId: string, profile: Profile) {
    const next = { ...profile, version: profile.version + 1 };
    const row = (
      await this.db.query(
        "UPDATE profiles SET data=$1,version=$2,updated_at=now() WHERE user_id=$3 AND version=$4 RETURNING data",
        [next, next.version, userId, profile.version],
      )
    ).rows[0];
    if (!row)
      throw new HttpError(
        409,
        "profile_conflict",
        "Your profile changed on another device. Reload it before saving.",
      );
    return row.data as Profile;
  }
  async session(userId: string, access: string, refresh: string) {
    await this.db.query(
      "INSERT INTO auth_sessions(id,user_id,access_hash,refresh_hash,access_expires,refresh_expires) VALUES ($1,$2,$3,$4,$5,$6)",
      [
        randomUUID(),
        userId,
        hash(access),
        hash(refresh),
        new Date(Date.now() + 900000),
        new Date(Date.now() + 30 * 86400000),
      ],
    );
  }
  async authenticate(access: string) {
    return (
      await this.db.query(
        "SELECT user_id FROM auth_sessions WHERE access_hash=$1 AND access_expires>now() AND refresh_expires>now()",
        [hash(access)],
      )
    ).rows[0]?.user_id as string | undefined;
  }
  async rotate(refresh: string, access: string, nextRefresh: string) {
    return this.db.transaction(async (db) => {
      const row = (
        await db.query(
          "DELETE FROM auth_sessions WHERE refresh_hash=$1 AND refresh_expires>now() RETURNING user_id",
          [hash(refresh)],
        )
      ).rows[0];
      if (!row)
        throw new HttpError(
          401,
          "session_expired",
          "Your session expired. Sign in again.",
        );
      await new Store(db).session(row.user_id, access, nextRefresh);
      return row.user_id as string;
    });
  }
  async logout(refresh: string) {
    await this.db.query("DELETE FROM auth_sessions WHERE refresh_hash=$1", [
      hash(refresh),
    ]);
  }
  async saveAnalysis(userId: string, result: Analysis, payloadHash: string) {
    return this.db.transaction(async (db) => {
      // Serializes identical sync IDs across requests, including first insert.
      const existing = (
        await db.query(
          "SELECT data,payload_hash,user_id FROM analyses WHERE id=$1",
          [result.id],
        )
      ).rows[0];
      if (existing) {
        if (
          existing.user_id !== userId ||
          existing.payload_hash !== payloadHash
        )
          throw new HttpError(
            409,
            "idempotency_conflict",
            "This analysis ID already represents different data.",
          );
        return existing.data as Analysis;
      }
      let productId: string | null = null;
      if (result.input.product) {
        productId = randomUUID();
        await db.query(
          "INSERT INTO product_snapshots(id,external_id,fetched_at,data) VALUES ($1,$2,$3,$4)",
          [
            productId,
            result.input.product.id,
            result.input.product.fetchedAt,
            result.input.product,
          ],
        );
      }
      await db.query(
        "INSERT INTO analyses(id,user_id,product_snapshot_id,created_at,payload_hash,data) VALUES ($1,$2,$3,$4,$5,$6)",
        [result.id, userId, productId, result.createdAt, payloadHash, result],
      );
      return result;
    });
  }
  async history(userId: string) {
    return (
      await this.db.query(
        "SELECT data FROM analyses WHERE user_id=$1 ORDER BY created_at DESC LIMIT 200",
        [userId],
      )
    ).rows.map((r) => r.data) as Analysis[];
  }
  async analysis(userId: string, id: string) {
    const row = (
      await this.db.query(
        "SELECT data FROM analyses WHERE user_id=$1 AND id=$2",
        [userId, id],
      )
    ).rows[0];
    if (!row) throw new HttpError(404, "not_found", "Analysis not found.");
    return row.data as Analysis;
  }
  async deleteAnalysis(userId: string, id: string) {
    await this.db.query("DELETE FROM analyses WHERE user_id=$1 AND id=$2", [
      userId,
      id,
    ]);
    await this.cleanSnapshots();
  }
  async cleanSnapshots() {
    await this.db.query(
      "DELETE FROM product_snapshots WHERE NOT EXISTS (SELECT 1 FROM analyses WHERE product_snapshot_id=product_snapshots.id)",
    );
  }
  async messages(userId: string, id: string) {
    await this.analysis(userId, id);
    return (
      await this.db.query(
        "SELECT role,text,source,created_at FROM chat_messages WHERE user_id=$1 AND analysis_id=$2 ORDER BY created_at LIMIT 100",
        [userId, id],
      )
    ).rows;
  }
  async addMessages(
    userId: string,
    id: string,
    question: string,
    answer: string,
    source: string,
  ) {
    await this.db.transaction(async (db) => {
      for (const [role, text] of [
        ["user", question],
        ["assistant", answer],
      ])
        await db.query(
          "INSERT INTO chat_messages(id,user_id,analysis_id,role,text,source) VALUES ($1,$2,$3,$4,$5,$6)",
          [randomUUID(), userId, id, role, text, source],
        );
    });
  }
  async deleteMessages(userId: string, id: string) {
    await this.db.query(
      "DELETE FROM chat_messages WHERE user_id=$1 AND analysis_id=$2",
      [userId, id],
    );
  }
  async deleteUser(userId: string) {
    await this.db.query("DELETE FROM users WHERE id=$1", [userId]);
    await this.cleanSnapshots();
  }
}
