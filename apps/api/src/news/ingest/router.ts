import { Hono } from "hono";
import type { Database } from "@geodo/db";
import type { AppEnv } from "../../auth.js";

/**
 * Owned by the ingestion feature: /news/sources, /news/catalog, /news/items/:id, /news/saved.
 * Contract: packages/client/src/news-protocol.ts.
 */
export function createNewsSourcesRouter(_db: Database) {
  return new Hono<AppEnv>();
}

/** Starts the periodic fetch loop (no-op until implemented). Returns a stop function. */
export function startIngestion(_db: Database): () => void {
  return () => {};
}
