import { Hono } from "hono";
import type { Database } from "@geodo/db";
import type { AppEnv } from "../../auth.js";

/**
 * Owned by the ranking feature: /news/feed, /news/signals, /news/preferences, /news/bubble.
 * Contract: packages/client/src/news-protocol.ts.
 */
export function createNewsFeedRouter(_db: Database) {
  return new Hono<AppEnv>();
}

/** Starts the embedding/topic/event background worker (no-op until implemented). Returns a stop function. */
export function startRanking(_db: Database): () => void {
  return () => {};
}
