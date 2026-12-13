import { randomBytes, timingSafeEqual } from "node:crypto";
import { hash, verify } from "@node-rs/argon2";
import { devices, sessions, users, type Database } from "@geodo/db";
import { eq, sql } from "drizzle-orm";
import { Hono, type MiddlewareHandler } from "hono";
import { getConnInfo } from "@hono/node-server/conninfo";
import { HttpError, sha256Hex } from "./http.js";

export interface AuthContext {
  userId: string;
  deviceId: string;
  sessionId: string;
}

export type AppEnv = { Variables: { auth: AuthContext } };

const ARGON2ID = 2;
export const HASH_OPTS = { algorithm: ARGON2ID, memoryCost: 19456, timeCost: 2, parallelism: 1 } as const;
const MIN_PASSWORD = 10;
const TOUCH_INTERVAL_MS = 60_000;

export class RateLimiter {
  private hits = new Map<string, number[]>();
  constructor(
    private readonly limit: number,
    private readonly windowMs: number,
    private readonly now: () => number = Date.now,
  ) {}

  take(key: string): boolean {
    const t = this.now();
    const recent = (this.hits.get(key) ?? []).filter((x) => t - x < this.windowMs);
    if (recent.length >= this.limit) {
      this.hits.set(key, recent);
      return false;
    }
    recent.push(t);
    this.hits.set(key, recent);
    if (this.hits.size > 10_000) {
      for (const [k, v] of this.hits) if (v.every((x) => t - x >= this.windowMs)) this.hits.delete(k);
    }
    return true;
  }
}

const newToken = () => randomBytes(32).toString("base64url");
const tokenHash = (token: string) => sha256Hex(token);

export function clientKey(c: Parameters<MiddlewareHandler>[0]): string {
  const fwd = c.req.header("x-forwarded-for");
  if (fwd) {
    const last = fwd.split(",").at(-1)?.trim();
    if (last) return last;
  }
  try {
    return getConnInfo(c).remote.address ?? "unknown";
  } catch {
    return "unknown";
  }
}

async function readJson(c: Parameters<MiddlewareHandler>[0]): Promise<Record<string, unknown>> {
  try {
    const body: unknown = await c.req.json();
    if (body && typeof body === "object" && !Array.isArray(body)) return body as Record<string, unknown>;
  } catch {
    /* fallthrough */
  }
  throw new HttpError(400, "invalid_json");
}

const str = (v: unknown, max: number): string | null =>
  typeof v === "string" && v.length > 0 && v.length <= max ? v : null;

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function parseDevice(body: Record<string, unknown>) {
  let id: string | undefined;
  if (body.deviceId !== undefined && body.deviceId !== null) {
    if (typeof body.deviceId !== "string" || !UUID_RE.test(body.deviceId)) throw new HttpError(400, "invalid_device_id");
    id = body.deviceId.toLowerCase();
  }
  return {
    id,
    name: str(body.deviceName, 100) ?? "Unknown device",
    platform: str(body.platform, 50) ?? "unknown",
  };
}

export interface AuthOptions {
  loginLimiter?: RateLimiter;
}

export function createAuth(db: Database, opts: AuthOptions = {}) {
  const loginLimiter = opts.loginLimiter ?? new RateLimiter(5, 60_000);
  let dummyHash: Promise<string> | undefined;

  async function issueSession(userId: string, device: { id?: string; name: string; platform: string }) {
    const token = newToken();
    const deviceId = await db.transaction(async (tx) => {
      const { id, ...info } = device;
      let existing: { id: string; userId: string } | undefined;
      if (id) {
        [existing] = await tx.select({ id: devices.id, userId: devices.userId }).from(devices).where(eq(devices.id, id)).limit(1);
        if (existing && existing.userId !== userId) throw new HttpError(409, "device_conflict");
      }
      if (existing) {
        await tx.update(devices).set({ ...info, lastSeenAt: new Date() }).where(eq(devices.id, existing.id));
        await tx.insert(sessions).values({ userId, deviceId: existing.id, tokenHash: tokenHash(token) });
        return existing.id;
      }
      const [d] = await tx.insert(devices).values({ ...(id ? { id } : {}), userId, ...info, lastSeenAt: new Date() }).returning();
      await tx.insert(sessions).values({ userId, deviceId: d!.id, tokenHash: tokenHash(token) });
      return d!.id;
    });
    return { token, deviceId };
  }

  const router = new Hono<AppEnv>();

  router.get("/status", async (c) => {
    const [row] = await db.select({ n: sql<number>`count(*)::int` }).from(users);
    return c.json({ setupRequired: (row?.n ?? 0) === 0 });
  });

  router.post("/setup", async (c) => {
    const body = await readJson(c);
    const email = str(body.email, 254)?.trim().toLowerCase();
    const password = typeof body.password === "string" ? body.password : "";
    if (!email || !/^[^\s@]+@[^\s@]+$/.test(email)) throw new HttpError(400, "invalid_email");
    if (password.length < MIN_PASSWORD || password.length > 1024) throw new HttpError(400, "weak_password");
    const passwordHash = await hash(password, HASH_OPTS);
    const userId = await db.transaction(async (tx) => {
      await tx.execute(sql`select pg_advisory_xact_lock(7001)`);
      const [row] = await tx.select({ n: sql<number>`count(*)::int` }).from(users);
      if ((row?.n ?? 0) > 0) throw new HttpError(403, "setup_closed");
      const [u] = await tx.insert(users).values({ email, passwordHash }).returning({ id: users.id });
      return u!.id;
    });
    const { token, deviceId } = await issueSession(userId, parseDevice(body));
    return c.json({ token, deviceId, user: { id: userId, email } }, 201);
  });

  router.post("/login", async (c) => {
    if (!loginLimiter.take(clientKey(c))) {
      c.header("Retry-After", "60");
      throw new HttpError(429, "rate_limited");
    }
    const body = await readJson(c);
    const email = str(body.email, 254)?.trim().toLowerCase() ?? "";
    const password = typeof body.password === "string" ? body.password.slice(0, 1024) : "";
    const [user] = await db.select().from(users).where(eq(users.email, email)).limit(1);
    dummyHash ??= hash("geodo-dummy-password", HASH_OPTS);
    const stored = user?.passwordHash ?? (await dummyHash);
    let ok = false;
    try {
      ok = await verify(stored, password);
    } catch {
      ok = false;
    }
    if (!user || !user.passwordHash || !ok) throw new HttpError(401, "invalid_credentials");
    const { token, deviceId } = await issueSession(user.id, parseDevice(body));
    return c.json({ token, deviceId, user: { id: user.id, email: user.email } });
  });

  const requireAuth: MiddlewareHandler<AppEnv> = async (c, next) => {
    const header = c.req.header("authorization") ?? "";
    const m = /^Bearer ([A-Za-z0-9_-]{20,128})$/.exec(header);
    if (!m) throw new HttpError(401, "unauthorized");
    const presented = Buffer.from(tokenHash(m[1]!), "hex");
    const [row] = await db
      .select({ id: sessions.id, userId: sessions.userId, deviceId: sessions.deviceId, hash: sessions.tokenHash, lastUsedAt: sessions.lastUsedAt })
      .from(sessions)
      .where(eq(sessions.tokenHash, tokenHash(m[1]!)))
      .limit(1);
    const stored = row ? Buffer.from(row.hash, "hex") : null;
    if (!row || !stored || stored.length !== presented.length || !timingSafeEqual(stored, presented)) {
      throw new HttpError(401, "unauthorized");
    }
    if (!row.lastUsedAt || Date.now() - row.lastUsedAt.getTime() > TOUCH_INTERVAL_MS) {
      const now = new Date();
      await db.update(sessions).set({ lastUsedAt: now }).where(eq(sessions.id, row.id));
      await db.update(devices).set({ lastSeenAt: now }).where(eq(devices.id, row.deviceId));
    }
    c.set("auth", { userId: row.userId, deviceId: row.deviceId, sessionId: row.id });
    await next();
  };

  const authed = new Hono<AppEnv>();
  authed.use("*", requireAuth);

  authed.post("/logout", async (c) => {
    await db.delete(sessions).where(eq(sessions.id, c.get("auth").sessionId));
    return c.body(null, 204);
  });

  authed.get("/me", async (c) => {
    const { userId, deviceId } = c.get("auth");
    const [user] = await db.select().from(users).where(eq(users.id, userId)).limit(1);
    const [device] = await db.select().from(devices).where(eq(devices.id, deviceId)).limit(1);
    if (!user || !device) throw new HttpError(401, "unauthorized");
    return c.json({
      user: { id: user.id, email: user.email, displayName: user.displayName, locale: user.locale },
      device: { id: device.id, name: device.name, platform: device.platform },
    });
  });

  router.route("/", authed);
  return { router, requireAuth };
}
