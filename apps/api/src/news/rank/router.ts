import { Hono } from "hono";
import { and, eq, inArray } from "drizzle-orm";
import { z } from "zod";
import { newsItems, newsSaved, newsSignals, type Database } from "@geodo/db";
import { NEWS_TOPICS } from "@geodo/client";
import type { AppEnv } from "../../auth.js";
import { HttpError } from "../../http.js";
import { buildBubbleReport } from "./bubble.js";
import { createFeedService } from "./feed.js";
import { signalReward } from "./math.js";
import {
  applyIgnoredImpressions,
  applySignal,
  loadModel,
  sanitizePrefs,
  saveModel,
  syncColdStart,
} from "./model.js";

export { startRanking } from "./worker.js";

const signalSchema = z.object({
  itemId: z.uuid(),
  type: z.enum(["impression", "open", "read", "watch", "save", "dismiss", "less_like_this", "crystallized"]),
  value: z.number().finite().min(0).max(86_400).optional(),
  at: z.iso.datetime({ offset: true }),
});
const signalsBody = z.object({ signals: z.array(signalSchema).min(1).max(200) });
const prefsBody = z.object({
  topics: z.array(z.enum(NEWS_TOPICS)).max(NEWS_TOPICS.length),
  variety: z.number().min(0).max(1),
});

const bad = (code: string) => new HttpError(400, code);

/**
 * Owned by the ranking feature: /news/feed, /news/signals, /news/preferences, /news/bubble.
 * Contract: packages/client/src/news-protocol.ts.
 */
export function createNewsFeedRouter(db: Database, opts: { seed?: () => number } = {}) {
  const router = new Hono<AppEnv>();
  const feed = createFeedService(db, opts.seed);
  // Signal batches mutate one model row: serialize them.
  let chain: Promise<unknown> = Promise.resolve();
  const serial = <T>(fn: () => Promise<T>): Promise<T> => {
    const run = chain.then(fn, fn);
    chain = run.catch(() => {});
    return run;
  };

  router.post("/signals", async (c) => {
    const parsed = signalsBody.safeParse(await c.req.json().catch(() => null));
    if (!parsed.success) throw bad("invalid_signals");
    const signals = parsed.data.signals;
    const ids = [...new Set(signals.map((s) => s.itemId))];
    const found = await db.select().from(newsItems).where(inArray(newsItems.id, ids));
    const items = new Map(found.map((i) => [i.id, i]));
    const valid = signals.filter((s) => items.has(s.itemId));
    if (valid.length === 0) throw new HttpError(404, "item_not_found");

    await db.insert(newsSignals).values(valid.map((s) => ({ itemId: s.itemId, type: s.type, value: s.value ?? null, at: new Date(s.at) })));

    // A `save` signal also toggles the saved list (value 0 = unsave), so clients need one call.
    for (const s of valid) {
      if (s.type !== "save") continue;
      if (s.value === 0) await db.delete(newsSaved).where(eq(newsSaved.itemId, s.itemId));
      else await db.insert(newsSaved).values({ itemId: s.itemId }).onConflictDoNothing();
    }

    await serial(async () => {
      const model = await loadModel(db);
      let state = model.state;
      for (const s of valid) {
        const item = items.get(s.itemId)!;
        if (s.type === "impression") {
          const rows = await db
            .select({ type: newsSignals.type })
            .from(newsSignals)
            .where(and(eq(newsSignals.itemId, s.itemId), inArray(newsSignals.type, ["impression", "open"])));
          const opened = rows.some((r) => r.type === "open");
          const imps = rows.filter((r) => r.type === "impression").length;
          if (!opened && imps === 3) state = applyIgnoredImpressions(state, item.sourceId);
          continue;
        }
        const r = signalReward(s.type, s.value, item.wordCount);
        state = applySignal(state, { embedding: item.embedding, sourceId: item.sourceId, topic: item.topic }, r);
      }
      await saveModel(db, { prefs: model.prefs, state });
    });
    return c.json({ accepted: valid.length });
  });

  router.get("/preferences", async (c) => c.json((await loadModel(db)).prefs));

  router.put("/preferences", async (c) => {
    const parsed = prefsBody.safeParse(await c.req.json().catch(() => null));
    if (!parsed.success) throw bad("invalid_preferences");
    const prefs = sanitizePrefs(parsed.data);
    await serial(async () => {
      const model = await loadModel(db);
      await saveModel(db, { prefs, state: syncColdStart(model.state, prefs) });
    });
    return c.json(prefs);
  });

  router.get("/feed", async (c) => {
    const kind = c.req.query("kind") ?? "article";
    if (kind !== "article" && kind !== "video") throw bad("invalid_kind");
    const limitRaw = c.req.query("limit");
    const limit = limitRaw === undefined ? 20 : Number(limitRaw);
    if (!Number.isInteger(limit) || limit < 1 || limit > 30) throw bad("invalid_limit");
    return c.json(await feed.page(kind, limit, c.req.query("cursor") || undefined));
  });

  router.get("/bubble", async (c) => {
    const raw = c.req.query("days");
    const days = raw === undefined ? 28 : Number(raw);
    if (!Number.isInteger(days) || days < 1 || days > 365) throw bad("invalid_days");
    return c.json(await buildBubbleReport(db, days));
  });

  return router;
}
