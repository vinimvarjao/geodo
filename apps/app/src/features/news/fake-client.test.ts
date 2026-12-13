import "fake-indexeddb/auto";
import { beforeEach, describe, expect, it } from "vitest";
import { db } from "../../data/db";
import { cacheItem, getCached, pruneCache, setCachedSaved } from "./cache";
import { createFakeNews } from "./fake-client";

describe("fake news client: feed pagination", () => {
  it("walks the cursor chain without repeats until it ends", async () => {
    const { api } = createFakeNews({ articleCount: 45, videoCount: 5 });
    const seen: string[] = [];
    let cursor: string | undefined;
    let pages = 0;
    for (;;) {
      const res = await api.feed({ kind: "article", limit: 20, ...(cursor ? { cursor } : {}) });
      if (!res.ok) throw new Error("feed failed");
      pages++;
      seen.push(...res.value.entries.map((e) => e.item.id));
      if (!res.value.cursor) break;
      cursor = res.value.cursor;
    }
    expect(pages).toBe(3);
    expect(seen).toHaveLength(45);
    expect(new Set(seen).size).toBe(45);
    expect(seen.every((id) => id.startsWith("a-"))).toBe(true);
  });

  it("filters by kind and labels non-affinity slots with pairings", async () => {
    const { api } = createFakeNews();
    const res = await api.feed({ kind: "video", limit: 20 });
    if (!res.ok) throw new Error("feed failed");
    expect(res.value.entries.every((e) => e.item.kind === "video")).toBe(true);
    const all = await api.feed({ kind: "article", limit: 48 });
    if (!all.ok) throw new Error("feed failed");
    const lens = all.value.entries.find((e) => e.slot === "other_lens");
    expect(lens?.pairedWith).not.toBeNull();
    expect(all.value.entries.some((e) => e.slot === "serendipity")).toBe(true);
  });

  it("drops dismissed items from the next feed", async () => {
    const { api } = createFakeNews();
    const first = await api.feed({ kind: "article", limit: 5 });
    if (!first.ok) throw new Error("feed failed");
    const victim = first.value.entries[0]!.item.id;
    await api.signals([{ itemId: victim, type: "dismiss", at: new Date().toISOString() }]);
    const again = await api.feed({ kind: "article", limit: 5 });
    if (!again.ok) throw new Error("feed failed");
    expect(again.value.entries.map((e) => e.item.id)).not.toContain(victim);
  });

  it("returns saved items after a save signal", async () => {
    const { api } = createFakeNews();
    await api.signals([{ itemId: "a-2", type: "save", value: 1, at: "x" }]);
    const saved = await api.saved();
    expect(saved.ok && saved.value.items.map((i) => i.id)).toEqual(["a-2"]);
    await api.signals([{ itemId: "a-2", type: "save", value: 0, at: "x" }]);
    const none = await api.saved();
    expect(none.ok && none.value.items).toEqual([]);
  });
});

describe("fake news client: sources", () => {
  it("adds from the catalog once and marks it added", async () => {
    const { api } = createFakeNews();
    const before = await api.sources.catalog();
    if (!before.ok) throw new Error("catalog failed");
    const entry = before.value.entries.find((e) => !e.added)!;
    const res = await api.sources.add({ catalogKey: entry.key });
    expect(res.ok && res.value.source.catalogKey).toBe(entry.key);
    const dup = await api.sources.add({ catalogKey: entry.key });
    expect(dup.ok).toBe(false);
    const after = await api.sources.catalog();
    expect(after.ok && after.value.entries.find((e) => e.key === entry.key)?.added).toBe(true);
    const list = await api.sources.list();
    expect(list.ok && list.value.sources.some((s) => s.catalogKey === entry.key)).toBe(true);
  });

  it("adds by address, detects YouTube and rejects junk", async () => {
    const { api } = createFakeNews();
    const site = await api.sources.add({ url: "https://www.exemplo.com.br/blog" });
    expect(site.ok && site.value.source).toMatchObject({ kind: "rss", name: "exemplo.com.br" });
    const channel = await api.sources.add({ url: "https://www.youtube.com/@canal" });
    expect(channel.ok && channel.value.source.kind).toBe("youtube");
    expect((await api.sources.add({ url: "not a url" })).ok).toBe(false);
  });

  it("updates lean and enabled, then removes", async () => {
    const { api } = createFakeNews();
    const list = await api.sources.list();
    if (!list.ok) throw new Error("list failed");
    const id = list.value.sources[0]!.id;
    const upd = await api.sources.update(id, { bias: null, enabled: false });
    expect(upd.ok && upd.value.source).toMatchObject({ bias: null, enabled: false });
    await api.sources.remove(id);
    const after = await api.sources.list();
    expect(after.ok && after.value.sources.some((s) => s.id === id)).toBe(false);
  });

  it("stores preferences", async () => {
    const { api } = createFakeNews();
    await api.preferences.put({ topics: ["health"], variety: 1 });
    const got = await api.preferences.get();
    expect(got.ok && got.value).toEqual({ topics: ["health"], variety: 1 });
  });
});

describe("newsCache", () => {
  beforeEach(async () => {
    await db.newsCache.clear();
  });

  it("keeps the 50 newest unsaved items and every saved one", async () => {
    const { api } = createFakeNews({ articleCount: 60 });
    for (let i = 1; i <= 60; i++) {
      const r = await api.item(`a-${i}`);
      if (!r.ok) throw new Error("item failed");
      await cacheItem(r.value, db, 1000 + i);
    }
    expect(await db.newsCache.count()).toBe(50);
    expect(await getCached("a-1")).toBeUndefined();
    expect(await getCached("a-60")).toBeDefined();
  });

  it("never prunes saved items", async () => {
    const { api } = createFakeNews({ articleCount: 5 });
    for (let i = 1; i <= 5; i++) {
      const r = await api.item(`a-${i}`);
      if (!r.ok) throw new Error("item failed");
      await cacheItem(r.value, db, i);
    }
    await setCachedSaved("a-1", true);
    expect(await pruneCache(db, 2)).toBe(2);
    const ids = (await db.newsCache.toArray()).map((r) => r.id).sort();
    expect(ids).toEqual(["a-1", "a-4", "a-5"]);
    expect((await getCached("a-1"))?.item.saved).toBe(true);
  });
});
