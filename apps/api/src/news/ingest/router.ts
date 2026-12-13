import { newsItems, newsSaved, newsSources, type Database } from "@geodo/db";
import { NEWS_TOPICS, type NewsItem, type NewsItemFull, type NewsSource, type NewsTopic } from "@geodo/client";
import { and, count, desc, eq } from "drizzle-orm";
import { Hono } from "hono";
import { z } from "zod";
import type { AppEnv } from "../../auth.js";
import { HttpError } from "../../http.js";
import { CATALOG, catalogByKey } from "./catalog.js";
import { discoverFeeds, looksLikeFeed, parseFeedXml, type ParsedFeed } from "./feed.js";
import { FetchError, gatedFetch } from "./http.js";
import { FEED_MAX_BYTES, queueExtraction, refreshSource, runExtraction, startLoop, storeItems } from "./ingest.js";
import { isPublicHttpUrl } from "./url.js";
import { resolveYoutubeFeed } from "./youtube.js";

type SourceRow = typeof newsSources.$inferSelect;
type ItemRow = typeof newsItems.$inferSelect;

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const topicSchema = z.enum(NEWS_TOPICS as unknown as [NewsTopic, ...NewsTopic[]]);
const inputSchema = z.object({
  kind: z.enum(["rss", "youtube"]).optional(),
  url: z.string().trim().min(1).max(2048).optional(),
  catalogKey: z.string().max(100).optional(),
  name: z.string().trim().min(1).max(200).optional(),
  bias: z.number().min(-1).max(1).nullable().optional(),
  biasNote: z.string().max(500).nullable().optional(),
  topics: z.array(topicSchema).max(NEWS_TOPICS.length).optional(),
  enabled: z.boolean().optional(),
});
const patchSchema = z
  .object({
    name: z.string().trim().min(1).max(200),
    bias: z.number().min(-1).max(1).nullable(),
    biasNote: z.string().max(500).nullable(),
    topics: z.array(topicSchema).max(NEWS_TOPICS.length),
    enabled: z.boolean(),
    paywall: z.boolean(),
  })
  .partial()
  .strict();

const iso = (d: Date | null) => d?.toISOString() ?? null;

const serializeSource = (s: SourceRow, itemCount: number): NewsSource => ({
  id: s.id,
  kind: s.kind,
  name: s.name,
  feedUrl: s.feedUrl,
  siteUrl: s.siteUrl,
  lang: s.lang,
  bias: s.bias,
  biasNote: s.biasNote,
  topics: s.topics.filter((t): t is NewsTopic => (NEWS_TOPICS as readonly string[]).includes(t)),
  paywall: s.paywall,
  enabled: s.enabled,
  catalogKey: s.catalogKey,
  lastFetchedAt: iso(s.lastFetchedAt),
  lastError: s.lastError,
  itemCount,
});

const serializeItem = (i: ItemRow, source: Pick<SourceRow, "name" | "bias">, saved: boolean): NewsItem => ({
  id: i.id,
  kind: i.kind,
  sourceId: i.sourceId,
  sourceName: source.name,
  sourceBias: source.bias,
  url: i.url,
  title: i.title,
  summary: i.summary,
  author: i.author,
  imageUrl: i.imageUrl,
  lang: i.lang,
  publishedAt: i.publishedAt.toISOString(),
  topic: (i.topic as NewsTopic | null) ?? null,
  hasContent: i.kind === "article" ? Boolean(i.contentHtml) : Boolean(i.transcript),
  wordCount: i.wordCount,
  videoId: i.videoId,
  durationSeconds: i.durationSeconds,
  saved,
});

async function sourceWithCount(db: Database, id: string): Promise<NewsSource | null> {
  const [row] = await db.select().from(newsSources).where(eq(newsSources.id, id));
  if (!row) return null;
  const [c] = await db.select({ n: count() }).from(newsItems).where(eq(newsItems.sourceId, id));
  return serializeSource(row, c?.n ?? 0);
}

interface Resolved {
  kind: "rss" | "youtube";
  feedUrl: string;
  feed: ParsedFeed;
  etag: string | null;
  lastModified: string | null;
}

async function fetchValidated(feedUrl: string): Promise<Resolved | { html: string; finalUrl: string }> {
  if (!isPublicHttpUrl(feedUrl)) throw new HttpError(422, "invalid_url");
  let res;
  try {
    res = await gatedFetch(feedUrl, { maxBytes: FEED_MAX_BYTES, accept: "application/rss+xml, application/atom+xml, text/html;q=0.8, */*;q=0.5" });
  } catch (err) {
    throw new HttpError(422, "feed_unreachable", { detail: err instanceof FetchError ? err.message : "fetch_failed" });
  }
  if (!res.ok) throw new HttpError(422, "feed_unreachable", { detail: `http_${res.status}` });
  if (looksLikeFeed(res.text)) {
    try {
      const feed = parseFeedXml(res.text);
      return { kind: feed.isYoutube ? "youtube" : "rss", feedUrl: canonicalFeedUrl(res.finalUrl || feedUrl), feed, etag: res.etag, lastModified: res.lastModified };
    } catch {
      throw new HttpError(422, "invalid_feed");
    }
  }
  return { html: res.text, finalUrl: res.finalUrl || feedUrl };
}

/** Feed URLs keep their query (e.g. YouTube channel_id) but lose fragments. */
const canonicalFeedUrl = (u: string) => {
  try {
    const x = new URL(u);
    x.hash = "";
    return x.toString();
  } catch {
    return u;
  }
};

async function resolveInput(url: string): Promise<Resolved> {
  let target = url;
  if (!/^[a-z]+:\/\//i.test(target) && !/^@|^UC[\w-]{22}$/.test(target)) target = `https://${target}`;
  let yt: string | null;
  try {
    yt = await resolveYoutubeFeed(url);
  } catch {
    throw new HttpError(422, "youtube_channel_not_found");
  }
  if (yt) target = yt;
  const first = await fetchValidated(target);
  if ("feed" in first) return first;
  const candidates = discoverFeeds(first.html, first.finalUrl);
  for (const cand of candidates.slice(0, 3)) {
    try {
      const r = await fetchValidated(cand);
      if ("feed" in r) return r;
    } catch {
      /* try next */
    }
  }
  throw new HttpError(422, "no_feed_found");
}

export function createNewsSourcesRouter(db: Database) {
  const router = new Hono<AppEnv>();

  const parseBody = async <T extends z.ZodType>(c: { req: { json(): Promise<unknown> } }, schema: T): Promise<z.infer<T>> => {
    const body = await c.req.json().catch(() => null);
    const r = schema.safeParse(body);
    if (!r.success) throw new HttpError(400, "invalid_body");
    return r.data;
  };
  const idParam = (id: string) => {
    if (!UUID_RE.test(id)) throw new HttpError(404, "not_found");
    return id;
  };

  router.get("/sources", async (c) => {
    const rows = await db
      .select({ source: newsSources, n: count(newsItems.id) })
      .from(newsSources)
      .leftJoin(newsItems, eq(newsItems.sourceId, newsSources.id))
      .groupBy(newsSources.id)
      .orderBy(newsSources.name);
    return c.json({ sources: rows.map((r) => serializeSource(r.source, r.n)) });
  });

  router.get("/catalog", async (c) => {
    const added = await db.select({ key: newsSources.catalogKey, feedUrl: newsSources.feedUrl }).from(newsSources);
    const keys = new Set(added.flatMap((a) => (a.key ? [a.key] : [])));
    const feeds = new Set(added.map((a) => a.feedUrl));
    return c.json({
      entries: CATALOG.map(({ feedUrl, ...entry }) => ({ ...entry, added: keys.has(entry.key) || feeds.has(feedUrl) })),
    });
  });

  router.post("/sources", async (c) => {
    const input = await parseBody(c, inputSchema);
    const seed = input.catalogKey ? catalogByKey(input.catalogKey) : undefined;
    if (input.catalogKey && !seed) throw new HttpError(404, "catalog_entry_not_found");
    const target = seed?.feedUrl ?? input.url;
    if (!target) throw new HttpError(400, "invalid_body");
    const resolved = await resolveInput(target);
    const [dup] = await db.select({ id: newsSources.id }).from(newsSources).where(eq(newsSources.feedUrl, resolved.feedUrl));
    if (dup) throw new HttpError(409, "source_exists", { id: dup.id });
    const name = input.name ?? seed?.name ?? resolved.feed.title ?? new URL(resolved.feedUrl).hostname;
    const [row] = await db
      .insert(newsSources)
      .values({
        kind: seed?.kind ?? resolved.kind,
        feedUrl: resolved.feedUrl,
        siteUrl: seed?.siteUrl ?? resolved.feed.siteUrl,
        name,
        lang: seed?.lang ?? resolved.feed.lang,
        bias: input.bias !== undefined ? input.bias : (seed?.bias ?? null),
        biasNote: input.biasNote !== undefined ? input.biasNote : (seed?.biasNote ?? null),
        topics: input.topics ?? seed?.topics ?? [],
        paywall: seed?.paywall ?? false,
        enabled: input.enabled ?? true,
        catalogKey: seed?.key ?? null,
        lastFetchedAt: new Date(),
        etag: resolved.etag,
        lastModified: resolved.lastModified,
      })
      .returning();
    if (!row) throw new Error("insert_failed");
    await storeItems(db, row, resolved.feed);
    queueExtraction(db);
    return c.json({ source: await sourceWithCount(db, row.id) }, 201);
  });

  router.patch("/sources/:id", async (c) => {
    const id = idParam(c.req.param("id"));
    const patch = await parseBody(c, patchSchema);
    const [row] = await db
      .update(newsSources)
      .set({ ...patch, updatedAt: new Date() })
      .where(eq(newsSources.id, id))
      .returning({ id: newsSources.id });
    if (!row) throw new HttpError(404, "not_found");
    return c.json({ source: await sourceWithCount(db, id) });
  });

  router.delete("/sources/:id", async (c) => {
    const id = idParam(c.req.param("id"));
    const rows = await db.delete(newsSources).where(eq(newsSources.id, id)).returning({ id: newsSources.id });
    if (!rows.length) throw new HttpError(404, "not_found");
    return c.json(null);
  });

  router.post("/sources/:id/refresh", async (c) => {
    const id = idParam(c.req.param("id"));
    const [row] = await db.select().from(newsSources).where(eq(newsSources.id, id));
    if (!row) throw new HttpError(404, "not_found");
    const { newItems } = await refreshSource(db, row);
    if (newItems) queueExtraction(db);
    return c.json({ source: await sourceWithCount(db, id), newItems });
  });

  router.get("/items/:id", async (c) => {
    const id = idParam(c.req.param("id"));
    // Opening an article that the background queue has not reached yet: extract it now
    // (one page fetch, bounded by the fetch timeout) so the reader gets the full text.
    const [pending] = await db
      .select({ id: newsItems.id })
      .from(newsItems)
      .where(and(eq(newsItems.id, id), eq(newsItems.kind, "article"), eq(newsItems.extractStatus, "pending")));
    if (pending && process.env.NEWS_EXTRACT_ON_DEMAND !== "off") await runExtraction(db, 1, id).catch(() => 0);
    const [r] = await db
      .select({ item: newsItems, source: newsSources, saved: newsSaved.itemId })
      .from(newsItems)
      .innerJoin(newsSources, eq(newsSources.id, newsItems.sourceId))
      .leftJoin(newsSaved, eq(newsSaved.itemId, newsItems.id))
      .where(eq(newsItems.id, id));
    if (!r) throw new HttpError(404, "not_found");
    const full: NewsItemFull = {
      ...serializeItem(r.item, r.source, r.saved !== null),
      contentHtml: r.item.contentHtml,
      transcript: r.item.transcript,
      paywall: r.source.paywall,
    };
    return c.json(full);
  });

  router.get("/saved", async (c) => {
    const rows = await db
      .select({ item: newsItems, source: newsSources })
      .from(newsSaved)
      .innerJoin(newsItems, eq(newsItems.id, newsSaved.itemId))
      .innerJoin(newsSources, eq(newsSources.id, newsItems.sourceId))
      .orderBy(desc(newsSaved.savedAt))
      .limit(500);
    return c.json({ items: rows.map((r) => serializeItem(r.item, r.source, true)) });
  });

  router.post("/items/:id/save", async (c) => {
    const id = idParam(c.req.param("id"));
    const [exists] = await db.select({ id: newsItems.id }).from(newsItems).where(eq(newsItems.id, id));
    if (!exists) throw new HttpError(404, "not_found");
    await db.insert(newsSaved).values({ itemId: id }).onConflictDoNothing();
    return c.json({ saved: true });
  });

  router.delete("/items/:id/save", async (c) => {
    const id = idParam(c.req.param("id"));
    await db.delete(newsSaved).where(eq(newsSaved.itemId, id));
    return c.json({ saved: false });
  });

  return router;
}

/** Starts the periodic fetch loop (first run 2 min after boot, then every NEWS_FETCH_MINUTES). Returns a stop function. */
export function startIngestion(db: Database): () => void {
  return startLoop(db);
}

