import { PGlite } from "@electric-sql/pglite";
import { migrationsFolder, type Database } from "@geodo/db";
import { createHash } from "node:crypto";
import { cp, mkdtemp, readFile, readdir, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { createApp } from "../src/app.js";
import { RateLimiter } from "../src/auth.js";
import { LocalFileStorage } from "../src/storage.js";

export const sha = (data: string | Uint8Array) => createHash("sha256").update(data).digest("hex");

async function portableMigrations(): Promise<string> {
  const target = await mkdtemp(join(tmpdir(), "geodo-migrations-"));
  await cp(migrationsFolder, target, { recursive: true });
  for (const f of await readdir(target)) {
    if (!f.endsWith(".sql")) continue;
    const text = await readFile(join(target, f), "utf8");
    await writeFile(join(target, f), text.replace(/CREATE EXTENSION IF NOT EXISTS vector;\s*--> statement-breakpoint/g, ""));
  }
  return target;
}

export async function createTestApp(opts: { maxFileBytes?: number; loginLimit?: number; checkDb?: () => Promise<void> } = {}) {
  const client = new PGlite();
  const db = drizzle(client);
  await migrate(db, { migrationsFolder: await portableMigrations() });
  const dir = await mkdtemp(join(tmpdir(), "geodo-test-"));
  const app = createApp({
    env: { corsOrigin: "https://app.test,capacitor://localhost", maxFileBytes: opts.maxFileBytes ?? 10 * 1024 * 1024 },
    db: db as unknown as Database,
    storage: new LocalFileStorage(dir),
    checkDb: opts.checkDb ?? (async () => {}),
    auth: { loginLimiter: new RateLimiter(opts.loginLimit ?? 5, 60_000) },
  });
  const json = (body: unknown) => ({
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  const setup = async () => {
    const res = await app.request("/auth/setup", json({ email: "Me@Example.com", password: "correct horse battery" }));
    return ((await res.json()) as { token: string }).token;
  };
  return { app, json, setup, dir };
}
