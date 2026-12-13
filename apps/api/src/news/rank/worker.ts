import { and, cosineDistance, desc, eq, gte, isNull, lte, ne, isNotNull, sql } from "drizzle-orm";
import { newsItems, newsSources, type Database } from "@geodo/db";
import { NEWS_TOPICS, type NewsTopic } from "@geodo/client";
import { createTransformersEmbedder, passageText, queryText, type Embedder } from "./embedder.js";
import { SIM, cosine, simFromCos } from "./math.js";
import { loadModel, saveModel, syncColdStart } from "./model.js";
import { topicFromUrl } from "./url-topic.js";

export const EVENT_WINDOW_MS = 72 * 3_600_000;

export interface RankingOptions {
  embedder?: Embedder;
  batch?: number;
  /** Pause between items so the worker never monopolizes a constrained CPU. */
  yieldMs?: number;
  now?: () => Date;
}

const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

const asTopic = (t: string): NewsTopic | null => ((NEWS_TOPICS as readonly string[]).includes(t) ? (t as NewsTopic) : null);

/** Nearest prototype topic. */
export function nearestTopic(e: number[], prototypes: Record<string, number[]>): NewsTopic | null {
  let best: NewsTopic | null = null;
  let bestCos = -2;
  for (const t of NEWS_TOPICS) {
    const p = prototypes[t];
    if (!p) continue;
    const s = cosine(p, e);
    if (s > bestCos) {
      bestCos = s;
      best = t;
    }
  }
  return best;
}

/** Computes and caches topic prototypes in the model state (once per embedding model). */
export async function ensurePrototypes(db: Database, embedder: Embedder): Promise<Record<string, number[]>> {
  const model = await loadModel(db);
  const have = NEWS_TOPICS.every((t) => model.state.prototypes[t]?.length);
  if (have && model.state.prototypeModel === embedder.id) return model.state.prototypes;
  const vecs = await embedder.embed(NEWS_TOPICS.map(queryText));
  const prototypes: Record<string, number[]> = {};
  NEWS_TOPICS.forEach((t, i) => (prototypes[t] = vecs[i]!));
  const state = syncColdStart({ ...model.state, prototypes, prototypeModel: embedder.id }, model.prefs);
  await saveModel(db, { prefs: model.prefs, state });
  return prototypes;
}

/** Embeds one batch of un-embedded items; returns how many were processed. */
export async function processBatch(db: Database, embedder: Embedder, opts: RankingOptions = {}): Promise<number> {
  const batch = opts.batch ?? Number(process.env.NEWS_EMBED_BATCH ?? 16);
  const yieldMs = opts.yieldMs ?? 50;
  const pending = await db
    .select({
      id: newsItems.id,
      title: newsItems.title,
      url: newsItems.url,
      summary: newsItems.summary,
      contentText: newsItems.contentText,
      publishedAt: newsItems.publishedAt,
      sourceTopics: newsSources.topics,
    })
    .from(newsItems)
    .innerJoin(newsSources, eq(newsItems.sourceId, newsSources.id))
    .where(isNull(newsItems.embedding))
    .orderBy(desc(newsItems.publishedAt))
    .limit(Math.max(1, batch));
  if (pending.length === 0) return 0;

  const prototypes = await ensurePrototypes(db, embedder);
  let done = 0;
  for (const item of pending) {
    const [e] = await embedder.embed([passageText(item.title, item.summary, item.contentText)]);
    if (!e) continue;
    const only = item.sourceTopics.length === 1 ? asTopic(item.sourceTopics[0]!) : null;
    const topic = only ?? topicFromUrl(item.url) ?? nearestTopic(e, prototypes);

    const dist = cosineDistance(newsItems.embedding, e);
    const [near] = await db
      .select({ id: newsItems.id, eventId: newsItems.eventId, distance: sql<number>`${dist}` })
      .from(newsItems)
      .where(
        and(
          isNotNull(newsItems.embedding),
          ne(newsItems.id, item.id),
          gte(newsItems.publishedAt, new Date(item.publishedAt.getTime() - EVENT_WINDOW_MS)),
          lte(newsItems.publishedAt, new Date(item.publishedAt.getTime() + EVENT_WINDOW_MS)),
        ),
      )
      .orderBy(dist)
      .limit(1);
    const eventId = near && simFromCos(1 - Number(near.distance)) >= SIM.event ? (near.eventId ?? near.id) : item.id;

    await db.update(newsItems).set({ embedding: e, topic, eventId, updatedAt: new Date() }).where(eq(newsItems.id, item.id));
    done++;
    if (yieldMs > 0) await sleep(yieldMs);
  }
  return done;
}

/** Starts the embedding/topic/event worker. Strictly sequential, small batches. Returns a stop function. */
export function startRanking(db: Database, opts: RankingOptions = {}): () => void {
  const minutes = Math.max(1, Number(process.env.NEWS_RANK_MINUTES ?? 15));
  let embedder: Embedder | null = opts.embedder ?? null;
  let stopped = false;
  let running = false;
  const tick = async () => {
    if (stopped || running) return;
    running = true;
    try {
      embedder ??= createTransformersEmbedder();
      // Drain the backlog in small sequential batches (~45 ms/item), capped per tick so one
      // run never monopolises a small CPU. NEWS_RANK_MAX_PER_TICK (default 400).
      const cap = Math.max(1, Number(process.env.NEWS_RANK_MAX_PER_TICK ?? 400));
      let total = 0;
      while (!stopped && total < cap) {
        const n = await processBatch(db, embedder, opts);
        total += n;
        if (n === 0) break;
      }
      if (total > 0) console.log(`news ranking: embedded ${total} items`);
    } catch (err) {
      console.error("news ranking failed", err instanceof Error ? err.message : "unknown");
    } finally {
      running = false;
    }
  };
  const first = setTimeout(() => void tick(), 30_000);
  const timer = setInterval(() => void tick(), minutes * 60_000);
  first.unref();
  timer.unref();
  return () => {
    stopped = true;
    clearTimeout(first);
    clearInterval(timer);
  };
}
