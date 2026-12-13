import { randomUUID } from "node:crypto";
import { and, desc, eq, gte, inArray, notInArray, sql } from "drizzle-orm";
import { newsItems, newsSaved, newsSignals, newsSources, type Database } from "@geodo/db";
import type { FeedEntry, FeedResponse, NewsItem, NewsItemKind, NewsTopic } from "@geodo/client";
import { mulberry32 } from "./math.js";
import { epsilonFor, lambdaFor, loadModel } from "./model.js";
import { rankFeed, type Cand, type Ref } from "./rerank.js";

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
export const WINDOW_MS: Record<NewsItemKind, number> = { article: 72 * HOUR, video: 14 * DAY };
export const CONSUMED_TYPES = ["open", "read", "watch"] as const;
const MAX_CANDIDATES = 800;
const SNAPSHOT_TTL_MS = 30 * 60_000;
const SNAPSHOT_PAGES = 5;
const SNAPSHOT_MAX = 100;

type ItemRow = typeof newsItems.$inferSelect;
type SourceRow = typeof newsSources.$inferSelect;

export function toNewsItem(i: ItemRow, s: SourceRow, saved: boolean): NewsItem {
  return {
    id: i.id,
    kind: i.kind,
    sourceId: i.sourceId,
    sourceName: s.name,
    sourceBias: s.bias,
    url: i.url,
    title: i.title,
    summary: i.summary,
    author: i.author,
    imageUrl: i.imageUrl,
    lang: i.lang,
    publishedAt: i.publishedAt.toISOString(),
    topic: (i.topic as NewsTopic | null) ?? null,
    hasContent: Boolean(i.contentText?.trim() || i.transcript?.trim()),
    wordCount: i.wordCount,
    videoId: i.videoId,
    durationSeconds: i.durationSeconds,
    saved,
  };
}

interface Snapshot {
  expires: number;
  limit: number;
  generatedAt: string;
  entries: FeedEntry[];
}

export interface FeedService {
  page(kind: NewsItemKind, limit: number, cursor: string | undefined, now?: Date): Promise<FeedResponse>;
}

/** Per-item consumption (distinct items opened/read/watched) within a window, newest first. */
export async function consumedItems(db: Database, since: Date) {
  return db
    .select({
      item: newsItems,
      source: newsSources,
      lastAt: sql<Date>`max(${newsSignals.at})`,
    })
    .from(newsSignals)
    .innerJoin(newsItems, eq(newsSignals.itemId, newsItems.id))
    .innerJoin(newsSources, eq(newsItems.sourceId, newsSources.id))
    .where(and(inArray(newsSignals.type, [...CONSUMED_TYPES]), gte(newsSignals.at, since)))
    .groupBy(newsItems.id, newsSources.id)
    .orderBy(desc(sql`max(${newsSignals.at})`));
}

export function createFeedService(db: Database, seed?: () => number): FeedService {
  const snapshots = new Map<string, Snapshot>();

  async function build(kind: NewsItemKind, limit: number, now: Date): Promise<Snapshot> {
    const model = await loadModel(db, now);
    const since = new Date(now.getTime() - WINDOW_MS[kind]);

    const excluded = db
      .select({ id: newsSignals.itemId })
      .from(newsSignals)
      .where(inArray(newsSignals.type, ["open", "dismiss", "less_like_this"]));

    const rows = await db
      .select({ item: newsItems, source: newsSources, saved: sql<boolean>`${newsSaved.itemId} is not null` })
      .from(newsItems)
      .innerJoin(newsSources, eq(newsItems.sourceId, newsSources.id))
      .leftJoin(newsSaved, eq(newsSaved.itemId, newsItems.id))
      .where(
        and(
          eq(newsItems.kind, kind),
          eq(newsSources.enabled, true),
          gte(newsItems.publishedAt, since),
          notInArray(newsItems.id, excluded),
        ),
      )
      .orderBy(desc(newsItems.publishedAt))
      .limit(MAX_CANDIDATES);

    const impressionRows = await db
      .select({ itemId: newsSignals.itemId, n: sql<number>`count(*)::int` })
      .from(newsSignals)
      .where(and(eq(newsSignals.type, "impression"), gte(newsSignals.at, since)))
      .groupBy(newsSignals.itemId);
    const impressions = new Map(impressionRows.map((r) => [r.itemId, Number(r.n)]));

    const consumed = await consumedItems(db, new Date(now.getTime() - 28 * DAY));
    const topicCounts: Record<string, number> = {};
    for (const c of consumed) if (c.item.topic) topicCounts[c.item.topic] = (topicCounts[c.item.topic] ?? 0) + 1;
    const refInfo = new Map<string, { title: string; sourceName: string }>();
    const refs: Ref[] = [];
    for (const c of consumed) {
      if (!c.item.embedding || now.getTime() - new Date(c.lastAt).getTime() > 14 * DAY || refs.length >= 30) continue;
      refs.push({ id: c.item.id, e: c.item.embedding, bias: c.source.bias, eventId: c.item.eventId });
      refInfo.set(c.item.id, { title: c.item.title, sourceName: c.source.name });
    }

    const embedded = rows.filter((r) => r.item.embedding);
    const byId = new Map(rows.map((r) => [r.item.id, r]));
    const cands: Cand[] = embedded.map((r) => ({
      id: r.item.id,
      sourceId: r.item.sourceId,
      topic: r.item.topic,
      bias: r.source.bias,
      e: r.item.embedding!,
      hoursOld: Math.max(0, (now.getTime() - r.item.publishedAt.getTime()) / HOUR),
      eventId: r.item.eventId,
      impressions: impressions.get(r.item.id) ?? 0,
    }));

    const total = Math.min(SNAPSHOT_MAX, limit * SNAPSHOT_PAGES);
    const ranked = rankFeed({
      cands,
      centroids: model.state.centroids,
      sourceArms: model.state.sources,
      topicArms: model.state.topics,
      refs,
      topicCounts,
      declaredTopics: model.prefs.topics,
      lambda: lambdaFor(model.prefs.variety),
      epsilon: epsilonFor(model.prefs.variety),
      kind,
      pageSize: limit,
      total,
      rng: mulberry32(seed ? seed() : Math.floor(Math.random() * 2 ** 32)),
    });

    const entries: FeedEntry[] = ranked.map((r) => {
      const row = byId.get(r.id)!;
      let pairedWith: FeedEntry["pairedWith"] = null;
      if (r.pairedWithId) {
        const info = refInfo.get(r.pairedWithId) ?? (byId.get(r.pairedWithId) && {
          title: byId.get(r.pairedWithId)!.item.title,
          sourceName: byId.get(r.pairedWithId)!.source.name,
        });
        if (info) pairedWith = { id: r.pairedWithId, ...info };
      }
      return { item: toNewsItem(row.item, row.source, Boolean(row.saved)), slot: r.slot, pairedWith };
    });

    // Recency fallback: items without embeddings only when embedded ones do not fill the snapshot.
    if (entries.length < total) {
      for (const r of rows) {
        if (r.item.embedding) continue;
        entries.push({ item: toNewsItem(r.item, r.source, Boolean(r.saved)), slot: "affinity", pairedWith: null });
        if (entries.length >= total) break;
      }
    }
    return { expires: now.getTime() + SNAPSHOT_TTL_MS, limit, generatedAt: now.toISOString(), entries };
  }

  return {
    async page(kind, limit, cursor, now = new Date()) {
      for (const [k, s] of snapshots) if (s.expires < now.getTime()) snapshots.delete(k);
      let snap: Snapshot | undefined;
      let offset = 0;
      let id = "";
      if (cursor) {
        const [cid, off] = cursor.split(".");
        const cached = cid ? snapshots.get(cid) : undefined;
        const o = Number(off);
        if (cached && Number.isInteger(o) && o >= 0) [snap, id, offset] = [cached, cid!, o];
      }
      if (!snap) {
        snap = await build(kind, limit, now);
        id = randomUUID();
        offset = 0;
        snapshots.set(id, snap);
        if (snapshots.size > 20) snapshots.delete(snapshots.keys().next().value!);
      }
      const entries = snap.entries.slice(offset, offset + snap.limit);
      const next = offset + snap.limit;
      if (entries.length > 0) {
        await db.insert(newsSignals).values(entries.map((e) => ({ itemId: e.item.id, type: "impression" as const, at: now })));
      }
      return { entries, cursor: next < snap.entries.length ? `${id}.${next}` : null, generatedAt: snap.generatedAt };
    },
  };
}
