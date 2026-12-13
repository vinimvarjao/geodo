import { PGlite } from "@electric-sql/pglite";
import { vector } from "@electric-sql/pglite-pgvector";
import { migrationsFolder, newsItems, newsSources, type Database } from "@geodo/db";
import { cp, mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Hono } from "hono";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { HttpError } from "../src/http.js";
import type { AppEnv } from "../src/auth.js";
import { createNewsFeedRouter } from "../src/news/rank/router.js";
import type { Embedder } from "../src/news/rank/embedder.js";
import { normalize } from "../src/news/rank/math.js";

export const DIM = 384;

/** Deterministic bag-of-words embedder: words hash into dimensions. No model, no network. */
export function createFakeEmbedder(): Embedder & { calls: number } {
  const e = {
    id: "fake",
    calls: 0,
    async embed(texts: string[]) {
      e.calls += texts.length;
      return texts.map((t) => {
        const v = new Array<number>(DIM).fill(0);
        for (const w of t.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(Boolean)) {
          let h = 2166136261;
          for (const ch of w) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
          v[(h >>> 0) % DIM]! += 1;
        }
        return normalize(v);
      });
    },
  };
  return e;
}

/** Unit vector along `axis`, optionally tilted toward `other` by `mix` (0..1) to control similarity. */
export function axisVec(axis: number, other = (axis + 1) % DIM, mix = 0): number[] {
  const v = new Array<number>(DIM).fill(0);
  v[axis] = 1 - mix;
  v[other] = (v[other] ?? 0) + mix;
  return normalize(v);
}

export async function createRankDb() {
  const client = new PGlite({ extensions: { vector } });
  const db = drizzle(client) as unknown as Database;
  const target = await mkdtemp(join(tmpdir(), "geodo-rank-migrations-"));
  await cp(migrationsFolder, target, { recursive: true });
  await migrate(drizzle(client), { migrationsFolder: target });
  return db;
}

export function createRankApp(db: Database, seed = 42) {
  const app = new Hono<AppEnv>();
  app.onError((err, c) => {
    if (err instanceof HttpError) return c.json({ error: err.code }, err.status);
    return c.json({ error: "internal_error" }, 500);
  });
  app.route("/news", createNewsFeedRouter(db, { seed: () => seed }));
  const call = async (method: string, path: string, body?: unknown) => {
    const res = await app.request(`/news${path}`, {
      method,
      headers: { "content-type": "application/json" },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
    return { status: res.status, body: (await res.json()) as any };
  };
  return { app, call };
}

let counter = 0;
export async function addSource(db: Database, over: Partial<typeof newsSources.$inferInsert> = {}) {
  counter++;
  const [s] = await db
    .insert(newsSources)
    .values({ kind: "rss", feedUrl: `https://s${counter}.test/feed`, name: `Source ${counter}`, ...over })
    .returning();
  return s!;
}

export async function addItem(
  db: Database,
  sourceId: string,
  over: Partial<typeof newsItems.$inferInsert> = {},
) {
  counter++;
  const [i] = await db
    .insert(newsItems)
    .values({
      sourceId,
      kind: "article",
      url: `https://x.test/${counter}`,
      title: `Title ${counter}`,
      publishedAt: new Date(Date.now() - 3_600_000),
      ...over,
    })
    .returning();
  return i!;
}
