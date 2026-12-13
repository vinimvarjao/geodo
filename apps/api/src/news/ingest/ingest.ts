import { newsItems, newsSaved, newsSignals, newsSources, type Database } from "@geodo/db";
import { and, desc, eq, lt, notInArray, sql } from "drizzle-orm";
import { fetchAndExtract } from "./extract.js";
import { parseFeedXml, type ParsedFeed, type ParsedItem } from "./feed.js";
import { FetchError, gatedFetch, pool } from "./http.js";
import { countWords, sanitizeHtml, htmlToText } from "./sanitize.js";

export const FEED_MAX_BYTES = 2 * 1024 * 1024;
export const KEEP_DAYS = 30;
export const SIGNAL_KEEP_DAYS = 90;
export const MAX_ITEMS_PER_FETCH = 100;
export const EXTRACT_PER_RUN = 60;
export const OVERALL_CONCURRENCY = 3;
const FEED_CONTENT_MIN_WORDS = 150;
const DAY = 24 * 3600_000;

type SourceRow = typeof newsSources.$inferSelect;

export type FeedFetch =
  | { notModified: true }
  | { notModified: false; feed: ParsedFeed; etag: string | null; lastModified: string | null };

/** Conditional GET + parse. Throws FetchError / Error with a short code on failure. */
export async function fetchFeed(source: Pick<SourceRow, "feedUrl" | "etag" | "lastModified">): Promise<FeedFetch> {
  const headers: Record<string, string> = {};
  if (source.etag) headers["If-None-Match"] = source.etag;
  if (source.lastModified) headers["If-Modified-Since"] = source.lastModified;
  const res = await gatedFetch(source.feedUrl, {
    maxBytes: FEED_MAX_BYTES,
    headers,
    accept: "application/rss+xml, application/atom+xml, application/xml, text/xml;q=0.9, */*;q=0.5",
  });
  if (res.notModified) return { notModified: true };
  if (!res.ok) throw new FetchError(`http_${res.status}`);
  let feed: ParsedFeed;
  try {
    feed = parseFeedXml(res.text);
  } catch {
    throw new FetchError("invalid_feed");
  }
  return { notModified: false, feed, etag: res.etag, lastModified: res.lastModified };
}

/** Inserts new items (deduped by canonical URL and guid). Returns the number inserted. */
export async function storeItems(db: Database, source: SourceRow, feed: ParsedFeed, now = new Date()): Promise<number> {
  const cutoff = now.getTime() - KEEP_DAYS * DAY;
  const existing = await db
    .select({ url: newsItems.url, guid: newsItems.guid })
    .from(newsItems)
    .where(eq(newsItems.sourceId, source.id));
  const seenUrls = new Set(existing.map((e) => e.url));
  const seenGuids = new Set(existing.flatMap((e) => (e.guid ? [e.guid] : [])));
  const fresh: ParsedItem[] = [];
  for (const it of feed.items.slice(0, MAX_ITEMS_PER_FETCH)) {
    if (it.publishedAt.getTime() < cutoff) continue;
    if (seenUrls.has(it.url) || (it.guid && seenGuids.has(it.guid))) continue;
    seenUrls.add(it.url);
    if (it.guid) seenGuids.add(it.guid);
    fresh.push(it);
  }
  if (!fresh.length) return 0;
  const isVideo = source.kind === "youtube";
  const rows = await db
    .insert(newsItems)
    .values(
      fresh.map((it) => ({
        sourceId: source.id,
        kind: isVideo ? ("video" as const) : ("article" as const),
        url: it.url,
        guid: it.guid,
        title: it.title,
        summary: it.summary,
        author: it.author,
        imageUrl: it.imageUrl,
        lang: source.lang ?? feed.lang,
        publishedAt: it.publishedAt,
        videoId: it.videoId,
        durationSeconds: it.durationSeconds,
        // Videos have no extraction step; paywalled sources keep title/summary/link only.
        extractStatus: isVideo || source.paywall ? "skipped" : "pending",
        // Feed-provided full text is sanitized now so extraction can skip the page fetch.
        ...feedContent(it, isVideo || source.paywall),
      })),
    )
    .onConflictDoNothing({ target: newsItems.url })
    .returning({ id: newsItems.id });
  return rows.length;
}

function feedContent(it: ParsedItem, skip: boolean) {
  if (skip || !it.contentHtml) return {};
  const html = sanitizeHtml(it.contentHtml, it.url);
  const text = htmlToText(html);
  const words = countWords(text);
  if (words < FEED_CONTENT_MIN_WORDS) return {};
  return { contentHtml: html, contentText: text, wordCount: words, extractStatus: "ok" };
}

/** Fetches one source and records the outcome. Never throws. */
export async function refreshSource(db: Database, source: SourceRow): Promise<{ newItems: number; error: string | null }> {
  const now = new Date();
  try {
    const res = await fetchFeed(source);
    if (res.notModified) {
      await db.update(newsSources).set({ lastFetchedAt: now, lastError: null, updatedAt: now }).where(eq(newsSources.id, source.id));
      return { newItems: 0, error: null };
    }
    const newItems = await storeItems(db, source, res.feed, now);
    await db
      .update(newsSources)
      .set({ lastFetchedAt: now, lastError: null, etag: res.etag, lastModified: res.lastModified, updatedAt: now })
      .where(eq(newsSources.id, source.id));
    return { newItems, error: null };
  } catch (err) {
    const error = err instanceof Error && /^[a-z0-9_]{3,40}$/.test(err.message) ? err.message : "fetch_failed";
    await db.update(newsSources).set({ lastFetchedAt: now, lastError: error, updatedAt: now }).where(eq(newsSources.id, source.id));
    return { newItems: 0, error };
  }
}

/** Fills content for pending articles, newest first, sequentially. `onlyId` extracts one item on demand. */
export async function runExtraction(db: Database, limit = EXTRACT_PER_RUN, onlyId?: string): Promise<number> {
  const pending = await db
    .select({
      id: newsItems.id,
      url: newsItems.url,
      summary: newsItems.summary,
      paywall: newsSources.paywall,
    })
    .from(newsItems)
    .innerJoin(newsSources, eq(newsSources.id, newsItems.sourceId))
    .where(
      and(
        eq(newsItems.kind, "article"),
        eq(newsItems.extractStatus, "pending"),
        eq(newsSources.enabled, true),
        onlyId ? eq(newsItems.id, onlyId) : undefined,
      ),
    )
    .orderBy(desc(newsItems.publishedAt))
    .limit(limit);
  let done = 0;
  for (const item of pending) {
    const now = new Date();
    if (item.paywall) {
      await db.update(newsItems).set({ extractStatus: "skipped", updatedAt: now }).where(eq(newsItems.id, item.id));
      done++;
      continue;
    }
    const out = await fetchAndExtract(item.url, item.summary);
    if (out.status === "ok") {
      await db
        .update(newsItems)
        .set({
          extractStatus: "ok",
          contentHtml: out.data.contentHtml,
          contentText: out.data.contentText,
          wordCount: out.data.wordCount,
          // Keep a feed-provided image; fall back to the page's og:image.
          imageUrl: sql`coalesce(${newsItems.imageUrl}, ${out.data.imageUrl})`,
          updatedAt: now,
        })
        .where(eq(newsItems.id, item.id));
    } else {
      await db.update(newsItems).set({ extractStatus: out.status, updatedAt: now }).where(eq(newsItems.id, item.id));
    }
    done++;
  }
  return done;
}

/** Drops items older than KEEP_DAYS unless saved or signaled within SIGNAL_KEEP_DAYS. Returns rows removed. */
export async function pruneItems(db: Database, now = new Date()): Promise<number> {
  const cutoff = new Date(now.getTime() - KEEP_DAYS * DAY);
  const signalCutoff = new Date(now.getTime() - SIGNAL_KEEP_DAYS * DAY);
  const rows = await db
    .delete(newsItems)
    .where(
      and(
        lt(newsItems.publishedAt, cutoff),
        notInArray(newsItems.id, db.select({ id: newsSaved.itemId }).from(newsSaved)),
        notInArray(newsItems.id, db.select({ id: newsSignals.itemId }).from(newsSignals).where(sql`${newsSignals.at} > ${signalCutoff}`)),
      ),
    )
    .returning({ id: newsItems.id });
  return rows.length;
}

let running = false;

/** One full pass: fetch enabled sources (3 at a time, 1 per host), extract, prune. */
export async function runIngestion(db: Database): Promise<void> {
  if (running) return;
  running = true;
  try {
    const sources = await db.select().from(newsSources).where(eq(newsSources.enabled, true)).orderBy(sql`${newsSources.lastFetchedAt} asc nulls first`);
    await pool(sources, OVERALL_CONCURRENCY, async (s) => {
      await refreshSource(db, s);
    });
    await runExtraction(db);
    await pruneItems(db);
  } catch (err) {
    console.error("news ingestion failed", err instanceof Error ? err.message : "unknown");
  } finally {
    running = false;
  }
}

let extracting = false;

/** Background extraction for a few pending items (used after adding/refreshing a source). */
export function queueExtraction(db: Database, limit = EXTRACT_PER_RUN): void {
  if (extracting || process.env.NEWS_EXTRACT_ON_DEMAND === "off") return;
  extracting = true;
  setTimeout(() => {
    runExtraction(db, limit)
      .catch((err) => console.error("news extraction failed", err instanceof Error ? err.message : "unknown"))
      .finally(() => {
        extracting = false;
      });
  }, 0);
}

export interface Schedule {
  intervalMs: number;
  firstDelayMs: number;
}

export function scheduleFromEnv(env: NodeJS.ProcessEnv = process.env): Schedule {
  const minutes = Number(env.NEWS_FETCH_MINUTES ?? 60);
  return { intervalMs: (Number.isFinite(minutes) && minutes >= 1 ? minutes : 60) * 60_000, firstDelayMs: 2 * 60_000 };
}

/** Interval with ±10% jitter so restarts and many instances do not align. */
export const jittered = (ms: number, rnd: () => number = Math.random): number => Math.round(ms * (0.9 + rnd() * 0.2));

export function startLoop(db: Database, schedule: Schedule = scheduleFromEnv()): () => void {
  let timer: NodeJS.Timeout | undefined;
  let stopped = false;
  const tick = async () => {
    await runIngestion(db);
    if (!stopped) { timer = setTimeout(tick, jittered(schedule.intervalMs)); timer.unref?.(); }
  };
  timer = setTimeout(tick, schedule.firstDelayMs);
  timer.unref?.();
  return () => {
    stopped = true;
    if (timer) clearTimeout(timer);
  };
}

