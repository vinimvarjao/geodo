import type { NewsItemFull } from "@geodo/client";
import { db as defaultDb, type GeodoDb } from "../../data/db";

export const CACHE_KEEP = 50;

export interface NewsCacheRow {
  id: string;
  item: NewsItemFull;
  cachedAt: number;
  /** 1 when saved: saved items are never pruned. */
  saved: 0 | 1;
}

export async function cacheItem(item: NewsItemFull, store: GeodoDb = defaultDb, at = Date.now()): Promise<void> {
  await store.newsCache.put({ id: item.id, item, cachedAt: at, saved: item.saved ? 1 : 0 });
  await pruneCache(store);
}

export async function getCached(id: string, store: GeodoDb = defaultDb): Promise<NewsCacheRow | undefined> {
  return store.newsCache.get(id);
}

export async function setCachedSaved(id: string, saved: boolean, store: GeodoDb = defaultDb): Promise<void> {
  await store.newsCache.where("id").equals(id).modify((row) => {
    row.saved = saved ? 1 : 0;
    row.item = { ...row.item, saved };
  });
}

/** Keeps the newest `keep` unsaved items plus every saved one. */
export async function pruneCache(store: GeodoDb = defaultDb, keep = CACHE_KEEP): Promise<number> {
  const unsaved = (await store.newsCache.toArray()).filter((r) => r.saved === 0).sort((a, b) => b.cachedAt - a.cachedAt);
  const drop = unsaved.slice(keep).map((r) => r.id);
  if (drop.length > 0) await store.newsCache.bulkDelete(drop);
  return drop.length;
}

export async function recentCached(limit = 20, store: GeodoDb = defaultDb): Promise<NewsCacheRow[]> {
  return (await store.newsCache.orderBy("cachedAt").reverse().limit(limit).toArray());
}
