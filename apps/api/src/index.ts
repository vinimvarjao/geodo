import { serve } from "@hono/node-server";
import { createDb, runMigrations } from "@geodo/db";
import { sql } from "drizzle-orm";
import { mkdir } from "node:fs/promises";
import { createApp } from "./app.js";
import { LocalFileStorage } from "./storage.js";
import { loadEnv } from "./env.js";
import { startIngestion } from "./news/ingest/router.js";
import { startRanking } from "./news/rank/router.js";

const env = loadEnv();
const { db, pool } = createDb(env.databaseUrl);

await runMigrations(db);
await mkdir(env.filesDir, { recursive: true });

const app = createApp({
  env,
  db,
  storage: new LocalFileStorage(env.filesDir),
  checkDb: async () => {
    await db.execute(sql`select 1`);
  },
});

const server = serve({ fetch: app.fetch, port: env.port }, (info) => {
  console.log(`geodo api listening on :${info.port}`);
});

// Background news workers (disable with NEWS_WORKERS=off, e.g. on low-CPU hosts).
const stopWorkers =
  process.env.NEWS_WORKERS === "off" ? [] : [startIngestion(db), startRanking(db)];

const shutdown = () => {
  for (const stop of stopWorkers) stop();
  server.close();
  void pool.end().finally(() => process.exit(0));
};
process.on("SIGTERM", shutdown);
process.on("SIGINT", shutdown);
