import "fake-indexeddb/auto";
import type { Result, SyncRequest, SyncResponse } from "@geodo/client";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { GeodoDb } from "./db";
import { createHlc } from "./hlc";
import { CURSOR_KEY, getCursor, syncCycle } from "./sync";
import type { Annotation, Book, Position } from "./types";

const DEVICE = "dev-local";
const h = (ms: number, device = "dev-remote") => `${String(ms).padStart(15, "0")}-00000-${device}`;

let db: GeodoDb;
let n = 0;
beforeEach(async () => {
  db = new GeodoDb(`test-${n++}`);
  await db.open();
});

const ok = (value: Partial<SyncResponse>): Result<SyncResponse> => ({
  ok: true,
  value: { accepted: 0, superseded: 0, changes: {}, cursor: "1", hasMore: false, serverTime: "", ...value },
});

const book = (over: Partial<Book> = {}): Book => ({
  id: "b1",
  sha256: "a".repeat(64),
  title: "Local",
  format: "epub",
  size: 10,
  addedAt: 1000,
  updatedAt: 1000,
  hlc: h(1000, DEVICE),
  syncState: "local",
  dirty: 1,
  ...over,
});

const remoteBook = (title: string, hlc: string) => ({
  id: "b1",
  sha256: "a".repeat(64),
  title,
  author: null,
  language: null,
  format: "epub" as const,
  size: 10,
  coverSha256: null,
  addedAt: new Date(1000).toISOString(),
  hlc,
  deletedAt: null,
});

function run(sync: (req: SyncRequest) => Promise<Result<SyncResponse>>) {
  const clock = createHlc(DEVICE);
  return syncCycle({ db, deviceId: DEVICE, sync, receive: clock.receive });
}

describe("LWW apply", () => {
  it("ignores an older remote record", async () => {
    await db.books.put(book({ title: "Mine", hlc: h(2000, DEVICE), dirty: 0 }));
    await run(async () => ok({ changes: { books: [remoteBook("Old", h(1500))] } }));
    expect((await db.books.get("b1"))?.title).toBe("Mine");
  });

  it("applies a newer remote record, keeping local-only fields and clearing dirty", async () => {
    const cover = new Blob(["x"]);
    await db.books.put(book({ title: "Mine", hlc: h(1000, DEVICE), dirty: 1, cover, lastOpenedAt: 7 }));
    await run(async () => ok({ changes: { books: [remoteBook("New", h(3000))] } }));
    const row = await db.books.get("b1");
    expect(row).toMatchObject({ title: "New", dirty: 0, lastOpenedAt: 7 });
    expect(row?.cover).toBeInstanceOf(Blob);
  });

  it("inserts unknown remote records and advances the clock", async () => {
    const receive = vi.fn((x: string) => x);
    await syncCycle({
      db,
      deviceId: DEVICE,
      receive,
      sync: async () => ok({ changes: { books: [remoteBook("R", h(3000))] } }),
    });
    expect(receive).toHaveBeenCalledWith(h(3000));
    expect((await db.books.get("b1"))?.dirty).toBe(0);
  });

  it("applies positions and annotations", async () => {
    const pos = { bookId: "b1", deviceId: "other", cfi: "c", progress: 0.4, snippet: null, chapter: null, hlc: h(5), updatedAt: new Date(5).toISOString() };
    const ann = { id: "a1", bookId: "b1", kind: "highlight" as const, cfiRange: "r", color: "teal" as const, text: "t", note: null, createdAt: new Date(5).toISOString(), hlc: h(5), deletedAt: null };
    await run(async () => ok({ changes: { positions: [pos], annotations: [ann] } }));
    expect((await db.positions.get(["b1", "other"]))?.progress).toBe(0.4);
    expect((await db.annotations.get("a1"))?.color).toBe("teal");
  });

  it("drops a local event the server withdrew", async () => {
    const ev = { id: "e1", type: "reading_session", payload: { minutes: 2 }, at: 5, deviceId: "other" };
    await run(async () => ok({ changes: { events: [ev] } }));
    expect(await db.events.get("e1")).toBeDefined();
    await run(async () => ok({ changes: { events: [{ ...ev, payload: {}, deleted: true }] } }));
    expect(await db.events.get("e1")).toBeUndefined();
    // A withdrawn event never seen locally is not created.
    await run(async () => ok({ changes: { events: [{ ...ev, id: "e2", deleted: true }] } }));
    expect(await db.events.get("e2")).toBeUndefined();
  });
});

describe("dirty tracking", () => {
  it("pushes dirty records and clears them", async () => {
    await db.books.put(book());
    const seen: SyncRequest[] = [];
    await run(async (req) => (seen.push(req), ok({})));
    expect(seen[0]?.changes.books?.[0]?.id).toBe("b1");
    expect((await db.books.get("b1"))?.dirty).toBe(0);
  });

  it("keeps the record dirty when it changed during the request", async () => {
    await db.books.put(book());
    await run(async () => {
      await db.books.update("b1", { title: "Edited", hlc: h(9000, DEVICE), dirty: 1 });
      return ok({});
    });
    expect(await db.books.get("b1")).toMatchObject({ title: "Edited", dirty: 1 });
  });

  it("keeps everything dirty when the request fails", async () => {
    await db.books.put(book());
    const res = await run(async () => ({ ok: false, error: { kind: "network", status: 0, code: "network_error" } }));
    expect(res.ok).toBe(false);
    expect((await db.books.get("b1"))?.dirty).toBe(1);
    expect(await getCursor(db)).toBeNull();
  });

  it("pushes only own-device positions that are dirty", async () => {
    const mine: Position = { bookId: "b1", deviceId: DEVICE, cfi: "c", progress: 0.2, snippet: "", chapter: "", hlc: h(1, DEVICE), updatedAt: 1, dirty: 1 };
    await db.positions.bulkPut([mine, { ...mine, deviceId: "other", dirty: 0 }]);
    const seen: SyncRequest[] = [];
    await run(async (req) => (seen.push(req), ok({})));
    expect(seen[0]?.changes.positions?.map((p) => p.deviceId)).toEqual([DEVICE]);
  });

  it("pushes annotation tombstones", async () => {
    const a: Annotation = { id: "a1", bookId: "b1", kind: "highlight", cfiRange: "r", color: "yellow", text: "t", hlc: h(1, DEVICE), createdAt: 1, updatedAt: 1, deletedAt: 5, dirty: 1 };
    await db.annotations.put(a);
    const seen: SyncRequest[] = [];
    await run(async (req) => (seen.push(req), ok({})));
    expect(seen[0]?.changes.annotations?.[0]?.deletedAt).toBe(new Date(5).toISOString());
  });
});

describe("events", () => {
  it("is idempotent for remote events", async () => {
    const ev = { id: "e1", type: "reading_session", payload: { minutes: 3 }, at: 10, deviceId: "other" };
    await run(async () => ok({ changes: { events: [ev] } }));
    await run(async () => ok({ changes: { events: [{ ...ev, payload: { minutes: 99 } }] } }));
    const rows = await db.events.toArray();
    expect(rows).toHaveLength(1);
    expect(rows[0]?.payload).toEqual({ minutes: 3 });
    expect(rows[0]?.dirty).toBe(0);
  });

  it("does not re-push an echoed local event", async () => {
    await db.events.add({ id: "e2", type: "t", payload: {}, at: 1, deviceId: DEVICE, dirty: 1 });
    await run(async (req) => ok({ changes: { events: req.changes.events } }));
    expect(await db.events.where("dirty").equals(1).count()).toBe(0);
  });
});

describe("cursor and paging", () => {
  it("persists the cursor and sends it next time", async () => {
    await run(async () => ok({ cursor: "42" }));
    expect((await db.meta.get(CURSOR_KEY))?.value).toBe("42");
    const seen: SyncRequest[] = [];
    await run(async (req) => (seen.push(req), ok({ cursor: "42" })));
    expect(seen[0]?.cursor).toBe("42");
  });

  it("does not move the cursor on failure", async () => {
    await run(async () => ok({ cursor: "5" }));
    await run(async () => ({ ok: false, error: { kind: "http", status: 500, code: "boom" } }));
    expect(await getCursor(db)).toBe("5");
  });

  it("loops while hasMore, advancing the cursor each round", async () => {
    const cursors: (string | null)[] = [];
    const pages = [ok({ cursor: "1", hasMore: true }), ok({ cursor: "2", hasMore: true }), ok({ cursor: "3", hasMore: false })];
    const res = await run(async (req) => (cursors.push(req.cursor), pages.shift() as Result<SyncResponse>));
    expect(cursors).toEqual([null, "1", "2"]);
    expect(res.ok && res.value.rounds).toBe(3);
    expect(await getCursor(db)).toBe("3");
  });

  it("keeps pushing when more than one batch is dirty", async () => {
    await db.books.bulkPut([1, 2, 3].map((i) => book({ id: `b${i}`, hlc: h(i, DEVICE) })));
    const sizes: number[] = [];
    await syncCycle({
      db,
      deviceId: DEVICE,
      pushBatch: 2,
      receive: (x) => x,
      sync: async (req) => (sizes.push(req.changes.books?.length ?? 0), ok({})),
    });
    expect(sizes).toEqual([2, 1]);
  });
});

describe("cards sync", () => {
  const remoteCard = (front: string, hlc: string) => ({
    id: "c1",
    reflectionId: "r1",
    front,
    back: "A",
    fsrs: { due: new Date(5000).toISOString(), reps: 0 },
    due: new Date(5000).toISOString(),
    createdAt: new Date(1000).toISOString(),
    hlc,
    deletedAt: null,
  });

  it("pushes dirty cards and clears the flag", async () => {
    await db.cards.put({ id: "c1", reflectionId: null, front: "Q", back: "A", fsrs: {}, due: 5000, createdAt: 1000, hlc: h(1000, DEVICE), dirty: 1 });
    let sent: SyncRequest | undefined;
    await run(async (req) => {
      sent = req;
      return ok({});
    });
    expect(sent?.changes.cards?.map((c) => c.id)).toEqual(["c1"]);
    expect((await db.cards.get("c1"))?.dirty).toBe(0);
  });

  it("applies newer remote cards and ignores older ones", async () => {
    await run(async () => ok({ changes: { cards: [remoteCard("Server", h(2000))] } }));
    expect((await db.cards.get("c1"))?.front).toBe("Server");
    await run(async () => ok({ changes: { cards: [remoteCard("Older", h(1500))] } }));
    expect((await db.cards.get("c1"))?.front).toBe("Server");
    await run(async () => ok({ changes: { cards: [remoteCard("Newer", h(3000))] } }));
    expect((await db.cards.get("c1"))?.front).toBe("Newer");
  });
});

describe("reflections sync", () => {
  const remote = (hlc: string, over: Record<string, unknown> = {}) => ({
    id: "r1",
    sourceType: "book" as const,
    sourceId: "b1",
    sourceTitle: "Book",
    prompt: "recall" as const,
    text: "remote text",
    inputMode: "text" as const,
    audioSeconds: null,
    createdAt: "2026-01-01T00:00:00.000Z",
    status: "pending" as const,
    crystal: null,
    crystallizedAt: null,
    hlc,
    deletedAt: null,
    ...over,
  });
  const localRow = (over = {}) => ({
    id: "r1",
    sourceType: "book" as const,
    sourceId: "b1",
    sourceTitle: "Book",
    prompt: "recall" as const,
    text: "local text",
    inputMode: "text" as const,
    audioSeconds: null,
    lang: "en" as const,
    createdAt: 1000,
    status: "pending" as const,
    crystal: null,
    crystallizedAt: null,
    hlc: h(1000, DEVICE),
    dirty: 1 as const,
    ...over,
  });

  it("pushes dirty reflections and clears the flag", async () => {
    await db.reflections.add(localRow());
    const sync = vi.fn(async (req: SyncRequest) => {
      expect(req.changes.reflections?.[0]).toMatchObject({ id: "r1", createdAt: "1970-01-01T00:00:01.000Z", deletedAt: null });
      return ok({});
    });
    await syncCycle({ deviceId: DEVICE, sync, db });
    expect((await db.reflections.get("r1"))?.dirty).toBe(0);
  });

  it("applies a newer remote crystal, keeping the device language, and ignores older ones", async () => {
    await db.reflections.add(localRow({ dirty: 0 }));
    const crystal = { summary: "S", feedback: "F", misconceptions: [], gaps: [], connections: [], questions: [], flashcards: [] };
    const newer = remote(h(5000), { status: "crystallized", crystal, crystallizedAt: "2026-01-02T00:00:00.000Z" });
    await syncCycle({ deviceId: DEVICE, receive: (x) => x, sync: async () => ok({ changes: { reflections: [newer] } }), db });
    const got = await db.reflections.get("r1");
    expect(got).toMatchObject({ status: "crystallized", lang: "en", dirty: 0, hlc: h(5000) });
    expect(got?.crystal?.summary).toBe("S");

    await syncCycle({ deviceId: DEVICE, receive: (x) => x, sync: async () => ok({ changes: { reflections: [remote(h(100), { text: "stale" })] } }), db });
    expect((await db.reflections.get("r1"))?.text).toBe("remote text");
  });

  it("local edit with a newer hlc wins over the remote copy", async () => {
    await db.reflections.add(localRow({ hlc: h(9000, DEVICE) }));
    await syncCycle({ deviceId: DEVICE, receive: (x) => x, sync: async () => ok({ changes: { reflections: [remote(h(2000))] } }), db });
    expect((await db.reflections.get("r1"))?.text).toBe("local text");
  });
});
