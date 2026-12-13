import type { SyncBook, SyncCard, SyncChanges, SyncReflection, SyncRequest, SyncResponse } from "@geodo/client";
import { beforeEach, describe, expect, it } from "vitest";
import { events } from "@geodo/db";
import { eq, sql } from "drizzle-orm";
import { createTestApp, sha } from "./helpers.js";

let ctx: Awaited<ReturnType<typeof createTestApp>>;
const A = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const B = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const BOOK = "11111111-1111-4111-8111-111111111111";
const BOOK2 = "22222222-2222-4222-8222-222222222222";
const ANN = "33333333-3333-4333-8333-333333333333";
const EV = "44444444-4444-4444-8444-444444444444";

const hlc = (n: number, dev: string) => `${String(n).padStart(15, "0")}-00000-${dev}`;
const T = "2026-01-01T00:00:00.000Z";

const book = (id: string, h: string, extra: Partial<SyncBook> = {}): SyncBook => ({
  id,
  sha256: sha(id),
  title: "T",
  author: null,
  language: null,
  format: "epub",
  size: 10,
  coverSha256: null,
  addedAt: T,
  hlc: h,
  deletedAt: null,
  ...extra,
});

const REFL = "55555555-5555-4555-8555-555555555555";
const CARD = "66666666-6666-4666-8666-666666666666";

const reflection = (h: string, extra: Partial<SyncReflection> = {}): SyncReflection => ({
  id: REFL,
  sourceType: "book",
  sourceId: BOOK,
  sourceTitle: "T",
  prompt: "recall",
  text: "I learned things",
  inputMode: "text",
  audioSeconds: null,
  createdAt: T,
  status: "pending",
  crystal: null,
  crystallizedAt: null,
  hlc: h,
  deletedAt: null,
  ...extra,
});

const card = (h: string, extra: Partial<SyncCard> = {}): SyncCard => ({
  id: CARD,
  reflectionId: REFL,
  front: "q",
  back: "a",
  fsrs: { due: T, stability: 0, state: 0 },
  due: T,
  createdAt: T,
  hlc: h,
  deletedAt: null,
  ...extra,
});

interface Device {
  id: string;
  token: string;
  cursor: string | null;
  post: (body: unknown, token?: string) => Promise<Response>;
  sync: (changes?: SyncChanges, limit?: number) => Promise<SyncResponse>;
}

async function device(id: string): Promise<Device> {
  const res = await ctx.app.request("/auth/login", ctx.json({ email: "me@example.com", password: "correct horse battery", deviceId: id }));
  const body = (await res.json()) as { token: string; deviceId: string };
  expect(body.deviceId).toBe(id);
  const d: Device = {
    id,
    token: body.token,
    cursor: null,
    post: async (b, token = body.token) =>
      ctx.app.request("/sync", {
        method: "POST",
        headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
        body: JSON.stringify(b),
      }),
    sync: async (changes = {}, limit) => {
      const req: SyncRequest = { protocol: 1, deviceId: id, cursor: d.cursor, changes, ...(limit ? { limit } : {}) };
      const r = await d.post(req);
      expect(r.status).toBe(200);
      const out = (await r.json()) as SyncResponse;
      d.cursor = out.cursor;
      return out;
    },
  };
  return d;
}

const state = async (d: Device) => {
  const saved = d.cursor;
  d.cursor = null;
  const out: SyncChanges = {};
  for (;;) {
    const r = await d.sync({}, 3);
    for (const [k, v] of Object.entries(r.changes)) (out as Record<string, unknown[]>)[k] = [...((out as Record<string, unknown[]>)[k] ?? []), ...(v as unknown[])];
    if (!r.hasMore) break;
  }
  d.cursor = saved;
  return out;
};

let a: Device;
let b: Device;
beforeEach(async () => {
  ctx = await createTestApp();
  await ctx.setup();
  a = await device(A);
  b = await device(B);
});

describe("login deviceId", () => {
  it("reuses an existing device id for the same user", async () => {
    const again = await device(A);
    expect(again.id).toBe(A);
    const bad = await ctx.app.request("/auth/login", ctx.json({ email: "me@example.com", password: "correct horse battery", deviceId: "nope" }));
    expect(bad.status).toBe(400);
  });
});

describe("sync", () => {
  it("first full pull on an empty server returns cursor 0", async () => {
    const r = await a.sync();
    expect(r).toMatchObject({ accepted: 0, superseded: 0, changes: {}, cursor: "0", hasMore: false });
  });

  it("round-trips pushed records to another device", async () => {
    const pos = { bookId: BOOK, deviceId: A, cfi: "epubcfi(/6/2)", progress: 0.5, snippet: null, chapter: "One", hlc: hlc(2, A), updatedAt: T };
    const ann = { id: ANN, bookId: BOOK, kind: "note" as const, cfiRange: "r", color: "teal" as const, text: "x", note: "n", createdAt: T, hlc: hlc(2, A), deletedAt: null };
    const ev = { id: EV, type: "read", payload: { s: 1 }, at: 1_700_000_000_123, deviceId: A };
    const push = await a.sync({
      books: [book(BOOK, hlc(1, A))],
      positions: [pos],
      annotations: [ann],
      events: [ev],
      settings: [{ key: "goals", value: { daily: 20 }, hlc: hlc(1, A) }],
    });
    expect(push.accepted).toBe(5);
    expect(push.changes.books).toHaveLength(1);
    const pull = await b.sync();
    expect(pull.changes.books).toEqual([book(BOOK, hlc(1, A))]);
    expect(pull.changes.positions).toEqual([pos]);
    expect(pull.changes.annotations).toEqual([ann]);
    expect(pull.changes.events).toEqual([ev]);
    expect(pull.changes.settings).toEqual([{ key: "goals", value: { daily: 20 }, hlc: hlc(1, A) }]);
    expect(Number(pull.cursor)).toBeGreaterThan(0);
    const again = await b.sync();
    expect(again).toMatchObject({ changes: {}, hasMore: false, cursor: pull.cursor });
  });

  it("applies LWW in both directions and returns the server version when superseded", async () => {
    await a.sync({ books: [book(BOOK, hlc(5, A), { title: "new" })] });
    const stale = await b.sync({ books: [book(BOOK, hlc(3, B), { title: "old" })] });
    expect(stale).toMatchObject({ accepted: 0, superseded: 1 });
    expect(stale.changes.books?.[0]).toMatchObject({ title: "new", hlc: hlc(5, A) });
    const cur = Number(stale.cursor);
    const fresh = await b.sync({ books: [book(BOOK, hlc(9, B), { title: "newest" })] });
    expect(fresh.accepted).toBe(1);
    expect(Number(fresh.cursor)).toBeGreaterThan(cur);
    const pulled = await a.sync();
    expect(pulled.changes.books?.[0]?.title).toBe("newest");
    const same = await b.sync({ books: [book(BOOK, hlc(9, B), { title: "newest" })] });
    expect(same).toMatchObject({ accepted: 0, superseded: 0 });
  });

  it("superseded record is returned even when its seq is below the cursor", async () => {
    await a.sync({ books: [book(BOOK, hlc(5, A), { title: "srv" })] });
    const head = await b.sync();
    const r = await b.sync({ books: [book(BOOK, hlc(1, B))] });
    expect(r.cursor).toBe(head.cursor);
    expect(r.changes.books?.[0]?.title).toBe("srv");
  });

  it("round-trips reflections and cards, with LWW and tombstones", async () => {
    const push = await a.sync({ reflections: [reflection(hlc(2, A))], cards: [card(hlc(2, A))] });
    expect(push.accepted).toBe(2);
    const pull = await b.sync();
    expect(pull.changes.reflections).toEqual([reflection(hlc(2, A))]);
    expect(pull.changes.cards).toEqual([card(hlc(2, A))]);

    const done = reflection(hlc(5, B), { status: "crystallized", crystal: { summary: "s" }, crystallizedAt: T });
    expect((await b.sync({ reflections: [done] })).accepted).toBe(1);
    const stale = await a.sync({ reflections: [reflection(hlc(3, A), { text: "old" })], cards: [card(hlc(1, A), { front: "old" })] });
    expect(stale).toMatchObject({ accepted: 0, superseded: 2 });
    expect(stale.changes.reflections?.[0]).toMatchObject({ status: "crystallized", crystal: { summary: "s" } });

    await a.sync({ cards: [card(hlc(9, A), { deletedAt: "2026-02-01T00:00:00.000Z" })] });
    const s = await state(b);
    expect(s.cards?.[0]?.deletedAt).toBe("2026-02-01T00:00:00.000Z");
    expect(s.reflections).toHaveLength(1);
  });

  it("propagates tombstones", async () => {
    await a.sync({ books: [book(BOOK, hlc(1, A))] });
    await b.sync();
    await b.sync({ books: [book(BOOK, hlc(2, B), { deletedAt: "2026-02-01T00:00:00.000Z" })] });
    const r = await a.sync();
    expect(r.changes.books?.[0]?.deletedAt).toBe("2026-02-01T00:00:00.000Z");
  });

  it("inserts events idempotently", async () => {
    const ev = { id: EV, type: "read", payload: {}, at: 5, deviceId: A };
    expect((await a.sync({ events: [ev] })).accepted).toBe(1);
    const dup = await a.sync({ events: [ev] });
    expect(dup.accepted).toBe(0);
    expect(dup.changes.events).toBeUndefined();
    expect((await state(b)).events).toHaveLength(1);
  });

  it("propagates withdrawn events and never re-creates them from a push", async () => {
    const ev = { id: EV, type: "reading_session", payload: { minutes: 2 }, at: 5, deviceId: A };
    await a.sync({ events: [ev] });
    expect((await state(b)).events).toHaveLength(1);
    // Owner withdraws the event on the server (tombstone with a new seq).
    await ctx.db.update(events).set({ deletedAt: new Date(), payload: {}, seq: sql`nextval('sync_seq')` }).where(eq(events.id, EV));
    const pulled = (await state(b)).events ?? [];
    expect(pulled).toEqual([expect.objectContaining({ id: EV, deleted: true })]);
    // A device that still has it (e.g. after re-login) pushes it again: it stays withdrawn.
    expect((await a.sync({ events: [ev] })).accepted).toBe(0);
    expect((await state(b)).events?.every((e) => e.deleted)).toBe(true);
  });

  it("rejects positions of another device", async () => {
    await a.sync({ books: [book(BOOK, hlc(1, A))] });
    const pos = { bookId: BOOK, deviceId: B, cfi: "c", progress: 0.1, snippet: null, chapter: null, hlc: hlc(2, A), updatedAt: T };
    const r = await a.post({ protocol: 1, deviceId: A, cursor: null, changes: { positions: [pos] } });
    expect(r.status).toBe(403);
    expect((await state(a)).positions).toBeUndefined();
  });

  it("keeps one position per device and book", async () => {
    await a.sync({ books: [book(BOOK, hlc(1, A))] });
    const mk = (dev: string, p: number, n: number) => ({ bookId: BOOK, deviceId: dev, cfi: "c", progress: p, snippet: null, chapter: null, hlc: hlc(n, dev), updatedAt: T });
    await a.sync({ positions: [mk(A, 0.2, 2)] });
    await b.sync({ positions: [mk(B, 0.9, 3)] });
    await a.sync({ positions: [mk(A, 0.4, 4)] });
    const s = await state(a);
    expect(s.positions?.map((p) => [p.deviceId, p.progress]).sort()).toEqual([[A, 0.4], [B, 0.9]]);
  });

  it("paginates with hasMore and a monotonic cursor", async () => {
    const ids = Array.from({ length: 7 }, (_, i) => `00000000-0000-4000-8000-00000000000${i}`);
    await a.sync({ books: ids.map((id, i) => book(id, hlc(i + 1, A))) });
    b.cursor = null;
    const seen: string[] = [];
    let prev = -1;
    let pages = 0;
    for (;;) {
      const r = await b.sync({}, 3);
      pages++;
      expect(Number(r.cursor)).toBeGreaterThan(prev);
      prev = Number(r.cursor);
      seen.push(...(r.changes.books ?? []).map((x) => x.id));
      if (!r.hasMore) break;
    }
    expect(pages).toBe(3);
    expect(seen.sort()).toEqual(ids);
  });

  it("skips records for unknown books and does not require files", async () => {
    const pos = { bookId: BOOK2, deviceId: A, cfi: "c", progress: 0, snippet: null, chapter: null, hlc: hlc(1, A), updatedAt: T };
    const r = await a.sync({ positions: [pos], books: [book(BOOK, hlc(1, A))] });
    expect(r.accepted).toBe(1);
  });

  it("rejects protocol mismatch, bad device and bad body", async () => {
    const r1 = await a.post({ protocol: 2, deviceId: A, cursor: null, changes: {} });
    expect(r1.status).toBe(400);
    expect(((await r1.json()) as { error: string }).error).toBe("protocol_mismatch");
    expect((await a.post({ protocol: 1, deviceId: B, cursor: null, changes: {} })).status).toBe(403);
    expect((await a.post({ protocol: 1, deviceId: A, cursor: null, changes: { books: [{ id: "x" }] } })).status).toBe(400);
    expect((await ctx.app.request("/sync", { method: "POST", body: "{}" })).status).toBe(401);
  });

  it("converges two devices to identical state", async () => {
    await a.sync({ books: [book(BOOK, hlc(1, A), { title: "a1" }), book(BOOK2, hlc(1, A))], settings: [{ key: "k", value: 1, hlc: hlc(1, A) }] });
    await b.sync({ books: [book(BOOK, hlc(2, B), { title: "b2" })], settings: [{ key: "k", value: 2, hlc: hlc(2, B) }], events: [{ id: EV, type: "t", payload: {}, at: 1, deviceId: B }] });
    await a.sync({ books: [book(BOOK2, hlc(3, A), { deletedAt: T })] });
    await a.sync();
    await b.sync();
    const norm = (s: SyncChanges) => JSON.stringify(s, (_, v: unknown) => v);
    const sa = await state(a);
    const sb = await state(b);
    const sort = (s: SyncChanges) => ({ ...s, books: s.books?.slice().sort((x, y) => x.id.localeCompare(y.id)) });
    expect(norm(sort(sa))).toBe(norm(sort(sb)));
    expect(sa.books?.find((x) => x.id === BOOK)?.title).toBe("b2");
    expect(sa.books?.find((x) => x.id === BOOK2)?.deletedAt).toBe(T);
    expect(sa.settings).toEqual([{ key: "k", value: 2, hlc: hlc(2, B) }]);
  });
});
