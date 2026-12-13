import { PGlite } from "@electric-sql/pglite";
import { vector } from "@electric-sql/pglite-pgvector";
import { migrationsFolder, newsItems, newsSaved, newsSignals, newsSources, type Database } from "@geodo/db";
import { eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { Hono } from "hono";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { AppEnv } from "../src/auth.js";
import { HttpError } from "../src/http.js";
import { clearRobotsCache } from "../src/news/ingest/robots.js";
import { pruneItems, refreshSource, runExtraction, runIngestion } from "../src/news/ingest/ingest.js";
import { createNewsSourcesRouter } from "../src/news/ingest/router.js";
import { ATOM, RSS, YT } from "./news-ingest-fixtures.js";

process.env.NEWS_EXTRACT_ON_DEMAND = "off";

let db: Database;
let app: Hono<AppEnv>;
const routes = new Map<string, () => Response>();
const calls: { url: string; headers: Headers }[] = [];

const xml = (body: string, headers: Record<string, string> = {}) => () =>
  new Response(body, { status: 200, headers: { "content-type": "application/xml", ...headers } });
const html = (body: string) => () => new Response(body, { status: 200, headers: { "content-type": "text/html" } });

beforeAll(async () => {
  const client = new PGlite({ extensions: { vector } });
  db = drizzle(client) as unknown as Database;
  await migrate(drizzle(client), { migrationsFolder });
  app = new Hono<AppEnv>();
  app.onError((err, c) => (err instanceof HttpError ? c.json({ error: err.code }, err.status) : c.json({ error: "internal_error" }, 500)));
  app.route("/news", createNewsSourcesRouter(db));
});

beforeEach(async () => {
  routes.clear();
  calls.length = 0;
  clearRobotsCache();
  await db.delete(newsSources);
  vi.stubGlobal("fetch", async (input: string | URL | Request, init?: RequestInit) => {
    const url = String(input);
    calls.push({ url, headers: new Headers(init?.headers) });
    const r = routes.get(url);
    return r ? r() : new Response("nope", { status: 404 });
  });
});
afterEach(() => vi.unstubAllGlobals());

const req = (path: string, method = "GET", body?: unknown) =>
  app.request(`/news${path}`, { method, headers: { "content-type": "application/json" }, body: body ? JSON.stringify(body) : undefined });
const add = async (body: unknown) => {
  const res = await req("/sources", "POST", body);
  return { status: res.status, json: (await res.json()) as any };
};

describe("sources routes", () => {
  it("adds a source by feed URL, sets name/lang from the feed and stores items", async () => {
    routes.set("https://example.com/feed.xml", xml(RSS, { etag: '"v1"' }));
    const { status, json } = await add({ url: "https://example.com/feed.xml", bias: 0.2, topics: ["politics"] });
    expect(status).toBe(201);
    expect(json.source).toMatchObject({ kind: "rss", name: "Example News", lang: "pt", itemCount: 2, bias: 0.2, topics: ["politics"], enabled: true });
    expect(calls[0]?.headers.get("user-agent")).toContain("GeodoBot/1.0");
    const list = (await (await req("/sources")).json()) as any;
    expect(list.sources).toHaveLength(1);
    expect(list.sources[0].itemCount).toBe(2);
    expect((await add({ url: "https://example.com/feed.xml" })).status).toBe(409);
  });

  it("autodiscovers a feed from a site URL", async () => {
    routes.set("https://blog.example/", html(`<html><head><link rel="alternate" type="application/atom+xml" href="/atom.xml"></head></html>`));
    routes.set("https://blog.example/atom.xml", xml(ATOM));
    const { status, json } = await add({ url: "https://blog.example/" });
    expect(status).toBe(201);
    expect(json.source.feedUrl).toBe("https://blog.example/atom.xml");
    expect(json.source.name).toBe("Atom Blog");
  });

  it("resolves YouTube channel ids and handles", async () => {
    const id = "UCAAAAAAAAAAAAAAAAAAAAAA";
    const feed = `https://www.youtube.com/feeds/videos.xml?channel_id=${id}`;
    routes.set(feed, xml(YT));
    routes.set("https://www.youtube.com/@chan", html(`<link rel="canonical" href="https://www.youtube.com/channel/${id}">`));
    const a = await add({ url: "@chan" });
    expect(a.status).toBe(201);
    expect(a.json.source).toMatchObject({ kind: "youtube", feedUrl: feed, itemCount: 1 });
    const items = await db.select().from(newsItems);
    expect(items[0]).toMatchObject({ kind: "video", videoId: "abcdefghijk", extractStatus: "skipped" });
  });

  it("adds from the catalog and marks it as added", async () => {
    const before = (await (await req("/catalog")).json()) as any;
    expect(before.entries.find((e: any) => e.key === "g1")).toMatchObject({ added: false });
    expect(before.entries[0].feedUrl).toBeUndefined();
    routes.set("https://g1.globo.com/rss/g1/", xml(RSS));
    const { status, json } = await add({ catalogKey: "g1" });
    expect(status).toBe(201);
    expect(json.source).toMatchObject({ catalogKey: "g1", name: "g1", bias: 0, paywall: false });
    const after = (await (await req("/catalog")).json()) as any;
    expect(after.entries.find((e: any) => e.key === "g1").added).toBe(true);
    expect((await add({ catalogKey: "nope" })).status).toBe(404);
  });

  it("rejects bad input and unreachable feeds", async () => {
    expect((await add({})).status).toBe(400);
    expect((await add({ url: "http://localhost/feed" })).status).toBe(422);
    expect((await add({ url: "https://down.example/feed" })).status).toBe(422);
    routes.set("https://plain.example/", html("<html>no feeds</html>"));
    expect((await add({ url: "https://plain.example/" })).json.error).toBe("no_feed_found");
  });

  it("patches and validates", async () => {
    routes.set("https://example.com/feed.xml", xml(RSS));
    const id = (await add({ url: "https://example.com/feed.xml" })).json.source.id as string;
    const res = await req(`/sources/${id}`, "PATCH", { name: "Renamed", bias: -0.5, enabled: false, paywall: true, topics: ["economy"] });
    expect(((await res.json()) as any).source).toMatchObject({ name: "Renamed", bias: -0.5, enabled: false, paywall: true, topics: ["economy"] });
    expect((await req(`/sources/${id}`, "PATCH", { bias: 3 })).status).toBe(400);
    expect((await req(`/sources/${id}`, "PATCH", { topics: ["nope"] })).status).toBe(400);
    expect((await req("/sources/00000000-0000-4000-8000-000000000000", "PATCH", { name: "x" })).status).toBe(404);
  });

  it("deletes a source and cascades items, saves and signals", async () => {
    routes.set("https://example.com/feed.xml", xml(RSS));
    const id = (await add({ url: "https://example.com/feed.xml" })).json.source.id as string;
    const [item] = await db.select().from(newsItems);
    await req(`/items/${item?.id}/save`, "POST");
    await db.insert(newsSignals).values({ itemId: item!.id, type: "open", at: new Date() });
    expect((await req(`/sources/${id}`, "DELETE")).status).toBe(200);
    expect(await db.select().from(newsItems)).toHaveLength(0);
    expect(await db.select().from(newsSaved)).toHaveLength(0);
    expect(await db.select().from(newsSignals)).toHaveLength(0);
    expect((await req(`/sources/${id}`, "DELETE")).status).toBe(404);
  });

  it("refresh uses conditional GET and dedupes by url and guid", async () => {
    routes.set("https://example.com/feed.xml", xml(RSS, { etag: '"v1"', "last-modified": "Sat, 12 Dec 2026 10:00:00 GMT" }));
    const id = (await add({ url: "https://example.com/feed.xml" })).json.source.id as string;
    calls.length = 0;
    routes.set("https://example.com/feed.xml", () => new Response(null, { status: 304 }));
    let r = (await (await req(`/sources/${id}/refresh`, "POST")).json()) as any;
    expect(r.newItems).toBe(0);
    expect(calls[0]?.headers.get("if-none-match")).toBe('"v1"');
    expect(calls[0]?.headers.get("if-modified-since")).toBe("Sat, 12 Dec 2026 10:00:00 GMT");
    // Same story under a new URL but same guid is not stored again; a genuinely new one is.
    const changed = RSS.replace("https://example.com/a?utm_source=x&amp;id=1", "https://example.com/a-moved").replace("<item><title>Second</title>", "<item><title>Third</title><link>https://example.com/c</link><pubDate>Sat, 12 Dec 2026 11:00:00 GMT</pubDate></item><item><title>Second</title>");
    routes.set("https://example.com/feed.xml", xml(changed));
    r = (await (await req(`/sources/${id}/refresh`, "POST")).json()) as any;
    expect(r.newItems).toBe(1);
    expect(r.source.itemCount).toBe(3);
  });

  it("records lastError on failure and skips disabled sources in runs", async () => {
    routes.set("https://example.com/feed.xml", xml(RSS));
    const id = (await add({ url: "https://example.com/feed.xml" })).json.source.id as string;
    routes.set("https://example.com/feed.xml", () => new Response("err", { status: 500 }));
    const r = (await (await req(`/sources/${id}/refresh`, "POST")).json()) as any;
    expect(r.source.lastError).toBe("http_500");
    await req(`/sources/${id}`, "PATCH", { enabled: false });
    calls.length = 0;
    await runIngestion(db);
    expect(calls.filter((c) => c.url.endsWith("feed.xml"))).toHaveLength(0);
  });
});

describe("items and saved", () => {
  it("returns full items with saved state and supports save/unsave", async () => {
    routes.set("https://example.com/feed.xml", xml(RSS));
    await add({ url: "https://example.com/feed.xml", bias: 0.3 });
    const [row] = await db.select().from(newsItems).where(eq(newsItems.title, "Second"));
    let full = (await (await req(`/items/${row!.id}`)).json()) as any;
    expect(full).toMatchObject({ id: row!.id, kind: "article", sourceName: "Example News", sourceBias: 0.3, saved: false, contentHtml: null, hasContent: false, paywall: false });
    expect((await req(`/items/${row!.id}/save`, "POST")).status).toBe(200);
    expect((await req(`/items/${row!.id}/save`, "POST")).status).toBe(200);
    full = (await (await req(`/items/${row!.id}`)).json()) as any;
    expect(full.saved).toBe(true);
    const saved = (await (await req("/saved")).json()) as any;
    expect(saved.items.map((i: any) => i.id)).toEqual([row!.id]);
    expect(saved.items[0].saved).toBe(true);
    await req(`/items/${row!.id}/save`, "DELETE");
    expect(((await (await req("/saved")).json()) as any).items).toHaveLength(0);
    expect((await req("/items/not-a-uuid")).status).toBe(404);
    expect((await req("/items/00000000-0000-4000-8000-000000000000/save", "POST")).status).toBe(404);
  });
});

describe("extraction and pruning", () => {
  const para = "This is a reasonably long sentence about the news of the day that readers care about. ".repeat(4);
  const page = `<html><body><article><h1>H</h1><p>${para}</p><p>${para}</p><p>${para}</p></article></body></html>`;

  it("extracts pending articles, respects robots.txt and skips paywalled sources", async () => {
    routes.set("https://example.com/feed.xml", xml(RSS));
    routes.set("https://paid.example/feed.xml", xml(RSS.replace(/example\.com/g, "paid.example")));
    const free = (await add({ url: "https://example.com/feed.xml" })).json.source.id as string;
    const paid = (await add({ url: "https://paid.example/feed.xml" })).json.source.id as string;
    await req(`/sources/${paid}`, "PATCH", { paywall: true });
    await db.update(newsItems).set({ extractStatus: "pending" }).where(eq(newsItems.sourceId, paid));
    routes.set("https://example.com/robots.txt", () => new Response("User-agent: *\nDisallow: /b\n"));
    routes.set("https://example.com/a?id=1", html(page));
    routes.set("https://example.com/b", html(page));
    expect(await runExtraction(db)).toBe(4);
    const items = await db.select().from(newsItems);
    const by = (src: string, title: string) => items.find((i) => i.sourceId === src && i.title.startsWith(title))!;
    expect(by(free, "First")).toMatchObject({ extractStatus: "ok" });
    expect(by(free, "First").contentHtml).toContain("<p>");
    expect(by(free, "First").wordCount).toBeGreaterThan(100);
    expect(by(free, "Second").extractStatus).toBe("failed");
    expect(by(paid, "First")).toMatchObject({ extractStatus: "skipped", contentHtml: null });
    expect(calls.some((c) => c.url.startsWith("https://paid.example/") && !c.url.endsWith("feed.xml"))).toBe(false);
    const full = (await (await req(`/items/${by(free, "First").id}`)).json()) as any;
    expect(full.hasContent).toBe(true);
  });

  it("prunes old items unless saved or recently signaled", async () => {
    routes.set("https://example.com/feed.xml", xml(RSS));
    const id = (await add({ url: "https://example.com/feed.xml" })).json.source.id as string;
    const old = new Date(Date.now() - 40 * 86400_000);
    const mk = (n: number) => ({ sourceId: id, kind: "article" as const, url: `https://example.com/old-${n}`, title: `Old ${n}`, publishedAt: old });
    const rows = await db.insert(newsItems).values([mk(1), mk(2), mk(3), mk(4)]).returning({ id: newsItems.id, url: newsItems.url });
    const idOf = (n: number) => rows.find((r) => r.url.endsWith(`old-${n}`))!.id;
    await db.insert(newsSaved).values({ itemId: idOf(1) });
    await db.insert(newsSignals).values([
      { itemId: idOf(2), type: "open", at: new Date(Date.now() - 10 * 86400_000) },
      { itemId: idOf(3), type: "open", at: new Date(Date.now() - 120 * 86400_000) },
    ]);
    expect(await pruneItems(db)).toBe(2); // old-3 (stale signal) and old-4 (none)
    const left = (await db.select({ title: newsItems.title }).from(newsItems)).map((r) => r.title);
    expect(left).toContain("Old 1");
    expect(left).toContain("Old 2");
    expect(left).not.toContain("Old 3");
    expect(left).toContain("First & foremost");
  });

  it("does not store items older than 30 days", async () => {
    routes.set("https://example.com/feed.xml", xml(RSS.replace("Sat, 12 Dec 2026 10:00:00 GMT", "Mon, 01 Jan 2024 10:00:00 GMT")));
    const { json } = await add({ url: "https://example.com/feed.xml" });
    expect(json.source.itemCount).toBe(1);
  });

  it("refreshSource never throws", async () => {
    routes.set("https://example.com/feed.xml", xml(RSS));
    const id = (await add({ url: "https://example.com/feed.xml" })).json.source.id as string;
    routes.set("https://example.com/feed.xml", xml("<html>not a feed</html>"));
    const [row] = await db.select().from(newsSources).where(eq(newsSources.id, id));
    expect((await refreshSource(db, row!)).error).toBe("invalid_feed");
  });
});
