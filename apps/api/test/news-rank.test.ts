import { beforeEach, describe, expect, it } from "vitest";
import { newsItems, newsSignals, type Database } from "@geodo/db";
import { NEWS_TOPICS } from "@geodo/client";
import { processBatch } from "../src/news/rank/worker.js";
import { loadModel } from "../src/news/rank/model.js";
import { createTestApp } from "./helpers.js";
import { addItem, addSource, axisVec, createFakeEmbedder, createRankApp, createRankDb } from "./news-rank-helpers.js";

let db: Database;
let call: ReturnType<typeof createRankApp>["call"];

beforeEach(async () => {
  db = await createRankDb();
  call = createRankApp(db).call;
});

const sig = (itemId: string, type: string, value?: number) => ({ itemId, type, ...(value === undefined ? {} : { value }), at: new Date().toISOString() });

describe("worker", () => {
  it("fills embedding, topic and eventId, clusters the same story, respects single-topic sources", async () => {
    const emb = createFakeEmbedder();
    const multi = await addSource(db, { topics: [] });
    const single = await addSource(db, { topics: ["sports"] });
    const story = "Banco Central mantém juros e inflação segue resistente no país segundo analistas do mercado";
    const a = await addItem(db, multi.id, { title: story, summary: "juros inflação banco central" });
    const b = await addItem(db, single.id, { title: story, summary: "juros inflação banco central" });
    const c = await addItem(db, multi.id, { title: "Time vence clássico de futebol no estádio lotado", summary: "gol campeonato partida" });
    const done = await processBatch(db, emb, { yieldMs: 0, batch: 16 });
    expect(done).toBe(3);
    const rows = Object.fromEntries((await db.select().from(newsItems)).map((r) => [r.id, r]));
    for (const id of [a.id, b.id, c.id]) {
      expect(rows[id]!.embedding).toHaveLength(384);
      expect(rows[id]!.topic).toBeTruthy();
      expect((NEWS_TOPICS as readonly string[]).includes(rows[id]!.topic!)).toBe(true);
      expect(rows[id]!.eventId).toBeTruthy();
    }
    expect(rows[b.id]!.topic).toBe("sports");
    expect(rows[a.id]!.eventId).toBe(rows[b.id]!.eventId);
    expect(rows[c.id]!.eventId).not.toBe(rows[a.id]!.eventId);
    // prototypes cached once; a second pass has nothing to do and does not re-embed topics
    const callsBefore = emb.calls;
    expect(await processBatch(db, emb, { yieldMs: 0 })).toBe(0);
    expect(emb.calls).toBe(callsBefore);
    expect(Object.keys((await loadModel(db)).state.prototypes)).toHaveLength(NEWS_TOPICS.length);
  });

  it("processes at most one batch per run", async () => {
    const s = await addSource(db);
    for (let i = 0; i < 5; i++) await addItem(db, s.id, { title: `item ${i} unique${i}` });
    expect(await processBatch(db, createFakeEmbedder(), { yieldMs: 0, batch: 2 })).toBe(2);
    expect(await processBatch(db, createFakeEmbedder(), { yieldMs: 0, batch: 2 })).toBe(2);
  });
});

describe("signals", () => {
  it("validates input", async () => {
    const s = await addSource(db);
    const i = await addItem(db, s.id);
    expect((await call("POST", "/signals", { signals: [] })).status).toBe(400);
    expect((await call("POST", "/signals", { signals: [sig(i.id, "explode")] })).status).toBe(400);
    expect((await call("POST", "/signals", { signals: [sig("nope", "open")] })).status).toBe(400);
    expect((await call("POST", "/signals", { signals: [{ itemId: i.id, type: "open", at: "yesterday" }] })).status).toBe(400);
    expect((await call("POST", "/signals", { signals: [sig(i.id, "read", -4)] })).status).toBe(400);
    expect((await call("POST", "/signals", { signals: [sig("00000000-0000-4000-8000-000000000000", "open")] })).status).toBe(404);
    const ok = await call("POST", "/signals", { signals: [sig(i.id, "open"), sig("00000000-0000-4000-8000-000000000000", "open")] });
    expect(ok.body).toEqual({ accepted: 1 });
    expect(await db.select().from(newsSignals)).toHaveLength(1);
  });

  it("updates centroids and Beta arms incrementally", async () => {
    const s = await addSource(db);
    const i = await addItem(db, s.id, { embedding: axisVec(3), topic: "science" });
    await call("POST", "/signals", { signals: [sig(i.id, "save")] });
    const m = (await loadModel(db)).state;
    expect(m.centroids).toHaveLength(1);
    expect(m.sources[s.id]).toEqual({ a: 1.8, b: 1 });
    expect(m.topics.science).toEqual({ a: 1.8, b: 1 });
    await call("POST", "/signals", { signals: [sig(i.id, "less_like_this")] });
    expect((await loadModel(db)).state.sources[s.id]).toEqual({ a: 1.8, b: 2 });
  });

  it("three impressions without an open nudge only the source arm", async () => {
    const s = await addSource(db);
    const i = await addItem(db, s.id, { embedding: axisVec(3), topic: "science" });
    for (let k = 0; k < 3; k++) await call("POST", "/signals", { signals: [sig(i.id, "impression")] });
    const m = (await loadModel(db)).state;
    expect(m.sources[s.id]!.b).toBeCloseTo(1.1);
    expect(m.topics.science).toBeUndefined();
    expect(m.centroids).toHaveLength(0);
  });
});

describe("preferences", () => {
  it("round-trips, validates, and cold-starts centroids from cached prototypes", async () => {
    expect((await call("GET", "/preferences")).body).toEqual({ topics: [], variety: 0.3 });
    expect((await call("PUT", "/preferences", { topics: ["nope"], variety: 0.5 })).status).toBe(400);
    expect((await call("PUT", "/preferences", { topics: [], variety: 2 })).status).toBe(400);
    // prototypes come from the worker
    const s = await addSource(db);
    await addItem(db, s.id);
    await processBatch(db, createFakeEmbedder(), { yieldMs: 0 });
    const put = await call("PUT", "/preferences", { topics: ["science", "health"], variety: 0.8 });
    expect(put.body).toEqual({ topics: ["science", "health"], variety: 0.8 });
    expect((await call("GET", "/preferences")).body).toEqual(put.body);
    const m = await loadModel(db);
    expect(m.state.centroids.map((c) => c.seed)).toEqual(["science", "health"]);
    expect(m.state.topics.science).toEqual({ a: 2, b: 1 });
  });

  it("cold start applies when prototypes arrive after the preferences", async () => {
    await call("PUT", "/preferences", { topics: ["sports"], variety: 0.2 });
    expect((await loadModel(db)).state.centroids).toHaveLength(0);
    const s = await addSource(db);
    await addItem(db, s.id);
    await processBatch(db, createFakeEmbedder(), { yieldMs: 0 });
    expect((await loadModel(db)).state.centroids.map((c) => c.seed)).toEqual(["sports"]);
  });
});

describe("feed", () => {
  async function seed(count: number, kind: "article" | "video" = "article") {
    const sources = [await addSource(db, { bias: -0.8 }), await addSource(db, { bias: 0.8 }), await addSource(db, { bias: 0 })];
    const ids: string[] = [];
    for (let i = 0; i < count; i++) {
      const item = await addItem(db, sources[i % 3]!.id, {
        kind,
        embedding: axisVec(i * 3, i * 3 + 1, 0.2),
        topic: NEWS_TOPICS[i % NEWS_TOPICS.length]!,
        eventId: `e${i}`,
        publishedAt: new Date(Date.now() - (i + 1) * 600_000),
      });
      ids.push(item.id);
    }
    return { sources, ids };
  }

  it("validates query params", async () => {
    expect((await call("GET", "/feed?kind=podcast")).status).toBe(400);
    expect((await call("GET", "/feed?limit=31")).status).toBe(400);
    expect((await call("GET", "/feed?limit=0")).status).toBe(400);
    expect((await call("GET", "/feed")).status).toBe(200);
  });

  it("paginates a stable snapshot without repeats and records impressions", async () => {
    const { ids } = await seed(30);
    const p1 = (await call("GET", "/feed?limit=10")).body;
    expect(p1.entries).toHaveLength(10);
    expect(p1.cursor).toBeTruthy();
    const p2 = (await call("GET", `/feed?limit=10&cursor=${encodeURIComponent(p1.cursor)}`)).body;
    const p2again = (await call("GET", `/feed?limit=10&cursor=${encodeURIComponent(p1.cursor)}`)).body;
    expect(p2.entries.map((e: any) => e.item.id)).toEqual(p2again.entries.map((e: any) => e.item.id));
    const p3 = (await call("GET", `/feed?limit=10&cursor=${encodeURIComponent(p2.cursor)}`)).body;
    const all = [...p1.entries, ...p2.entries, ...p3.entries].map((e: any) => e.item.id);
    expect(new Set(all).size).toBe(30);
    expect(new Set(all)).toEqual(new Set(ids));
    expect(p3.cursor).toBeNull();
    expect(p1.generatedAt).toBe(p2.generatedAt);
    const imps = (await db.select().from(newsSignals)).filter((s) => s.type === "impression");
    expect(imps).toHaveLength(40); // p1 + p2 + p2again + p3
  });

  it("has slots, labels other_lens with pairedWith, and honors kind and exclusions", async () => {
    const { ids } = await seed(24);
    await seed(3, "video");
    const first = (await call("GET", "/feed?limit=20")).body;
    expect(first.entries).toHaveLength(20);
    expect(first.entries.every((e: any) => e.item.kind === "article")).toBe(true);
    expect(first.entries.filter((e: any) => e.slot === "serendipity").length).toBeGreaterThanOrEqual(1);
    for (const e of first.entries) if (e.slot !== "other_lens") expect(e.pairedWith).toBeNull();

    // opened and dismissed items never come back
    await call("POST", "/signals", { signals: [sig(ids[0]!, "open"), sig(ids[1]!, "dismiss")] });
    const again = (await call("GET", "/feed?limit=30")).body;
    const got = again.entries.map((e: any) => e.item.id);
    expect(got).not.toContain(ids[0]);
    expect(got).not.toContain(ids[1]);
    const videos = (await call("GET", "/feed?kind=video")).body;
    expect(videos.entries).toHaveLength(3);
  });

  it("other_lens pairs a read story with the opposite-bias coverage of the same event", async () => {
    const left = await addSource(db, { bias: -0.8, name: "Left Daily" });
    const right = await addSource(db, { bias: 0.8, name: "Right Post" });
    const read = await addItem(db, left.id, { embedding: axisVec(5), topic: "politics", eventId: "story", title: "Read story" });
    const opposite = await addItem(db, right.id, { embedding: axisVec(5, 6, 0.03), topic: "politics", eventId: "story", title: "Other framing" });
    for (let i = 0; i < 12; i++) {
      await addItem(db, left.id, { embedding: axisVec(100 + i * 4), topic: "science", eventId: `x${i}` });
    }
    await call("POST", "/signals", { signals: [sig(read.id, "open"), sig(read.id, "read", 120)] });
    const feed = (await call("GET", "/feed?limit=12")).body;
    const lens = feed.entries.find((e: any) => e.slot === "other_lens");
    expect(lens.item.id).toBe(opposite.id);
    expect(lens.pairedWith).toEqual({ id: read.id, title: "Read story", sourceName: "Left Daily" });
  });

  it("uses un-embedded items only as recency fallback, and skips disabled sources and old items", async () => {
    const s = await addSource(db);
    const off = await addSource(db, { enabled: false });
    const emb = await addItem(db, s.id, { embedding: axisVec(1), topic: "science" });
    const raw1 = await addItem(db, s.id, { publishedAt: new Date(Date.now() - 60_000), title: "raw newest" });
    const raw2 = await addItem(db, s.id, { publishedAt: new Date(Date.now() - 120_000), title: "raw older" });
    await addItem(db, off.id, { embedding: axisVec(2), topic: "science" });
    await addItem(db, s.id, { embedding: axisVec(3), topic: "science", publishedAt: new Date(Date.now() - 5 * 86_400_000) });
    const feed = (await call("GET", "/feed?limit=10")).body;
    expect(feed.entries.map((e: any) => e.item.id)).toEqual([emb.id, raw1.id, raw2.id]);
  });
});

describe("bubble", () => {
  async function consume(items: { id: string }[]) {
    await call("POST", "/signals", { signals: items.map((i) => sig(i.id, "open")) });
  }

  it("is empty with no consumption", async () => {
    const r = (await call("GET", "/bubble")).body;
    expect(r).toMatchObject({ windowDays: 28, itemsConsumed: 0, bubbleIndex: 0, alert: false });
    expect((await call("GET", "/bubble?days=0")).status).toBe(400);
  });

  it("scores a narrow diet above a varied one and alerts above 0.6", async () => {
    const sources: Awaited<ReturnType<typeof addSource>>[] = [];
    for (const bias of [-0.9, -0.4, 0, 0.4, 0.9]) sources.push(await addSource(db, { bias }));
    const mk = async (src: (typeof sources)[number], topic: string) =>
      addItem(db, src.id, { topic, embedding: axisVec(7), publishedAt: new Date(Date.now() - 3_600_000) });
    const pool: Record<string, { id: string }[]> = { narrow: [], varied: [] };
    for (let i = 0; i < 10; i++) pool.narrow!.push(await mk(sources[4]!, "politics"));
    for (let i = 0; i < 10; i++) pool.varied!.push(await mk(sources[i % 5]!, NEWS_TOPICS[i % NEWS_TOPICS.length]!));

    await consume(pool.narrow!);
    const narrow = (await call("GET", "/bubble")).body;
    expect(narrow.itemsConsumed).toBe(10);
    expect(narrow.topics).toEqual([{ topic: "politics", share: 1 }]);
    expect(narrow.alert).toBe(true);
    expect(narrow.bubbleIndex).toBeGreaterThan(0.6);
    expect(narrow.biasMean).toBeCloseTo(0.9);

    await db.delete(newsSignals);
    await consume(pool.varied!);
    const varied = (await call("GET", "/bubble")).body;
    expect(varied.bubbleIndex).toBeLessThan(narrow.bubbleIndex);
    expect(varied.alert).toBe(false);
    expect(varied.topicEntropy).toBeGreaterThan(narrow.topicEntropy);
    expect(varied.sourceEntropy).toBeGreaterThan(narrow.sourceEntropy);
    expect(varied.biasStd).toBeGreaterThan(narrow.biasStd);
  });
});

describe("auth", () => {
  it("requires the owner token", async () => {
    const { app, setup } = await createTestApp();
    for (const p of ["/news/feed", "/news/preferences", "/news/bubble"]) expect((await app.request(p)).status).toBe(401);
    const token = await setup();
    expect((await app.request("/news/preferences", { headers: { authorization: `Bearer ${token}` } })).status).toBe(200);
  });
});
