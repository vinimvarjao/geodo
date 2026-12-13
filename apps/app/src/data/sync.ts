import {
  SYNC_PROTOCOL_VERSION,
  type ApiError,
  type Result,
  type SyncChanges,
  type SyncRequest,
  type SyncResponse,
} from "@geodo/client";
import { db as defaultDb, type GeodoDb } from "./db";
import * as clock from "./hlc";
import {
  annotationFromSync,
  annotationToSync,
  bookFromSync,
  cardFromSync,
  cardToSync,
  bookToSync,
  eventFromSync,
  eventToSync,
  positionFromSync,
  positionToSync,
  reflectionFromSync,
  reflectionToSync,
  settingFromSync,
  settingToSync,
} from "./sync-mapping";

export const CURSOR_KEY = "syncCursor";
export const ACCOUNT_KEY = "syncAccount";
const PUSH_BATCH = 200;
const MAX_ROUNDS = 100;

export interface SyncDeps {
  deviceId: string;
  sync(req: SyncRequest): Promise<Result<SyncResponse>>;
  db?: GeodoDb;
  receive?: (hlc: string) => string;
  pushBatch?: number;
}

export interface SyncSummary {
  rounds: number;
  pushed: number;
  pulled: number;
}

/** Pushed hlc per record, used to clear the dirty flag only if the record was not edited meanwhile. */
interface Pushed {
  books: Map<string, string>;
  positions: Map<string, string>;
  annotations: Map<string, string>;
  settings: Map<string, string>;
  cards: Map<string, string>;
  events: string[];
  reflections: Map<string, string>;
}

const posKey = (bookId: string, deviceId: string): string => JSON.stringify([bookId, deviceId]);

async function collectDirty(db: GeodoDb, limit: number): Promise<{ changes: SyncChanges; pushed: Pushed; count: number; full: boolean }> {
  const [books, positions, annotations, events, settings, cards, reflections] = await Promise.all([
    db.books.where("dirty").equals(1).limit(limit).toArray(),
    db.positions.where("dirty").equals(1).limit(limit).toArray(),
    db.annotations.where("dirty").equals(1).limit(limit).toArray(),
    db.events.where("dirty").equals(1).limit(limit).toArray(),
    db.settings.where("dirty").equals(1).limit(limit).toArray(),
    db.cards.where("dirty").equals(1).limit(limit).toArray(),
    db.reflections.where("dirty").equals(1).limit(limit).toArray(),
  ]);
  const pushed: Pushed = {
    books: new Map(books.map((b) => [b.id, b.hlc])),
    positions: new Map(positions.map((p) => [posKey(p.bookId, p.deviceId), p.hlc])),
    annotations: new Map(annotations.map((a) => [a.id, a.hlc])),
    settings: new Map(settings.map((s) => [s.key, s.hlc])),
    cards: new Map(cards.map((c) => [c.id, c.hlc])),
    events: events.map((e) => e.id),
    reflections: new Map(reflections.map((r) => [r.id, r.hlc])),
  };
  const changes: SyncChanges = {};
  if (books.length) changes.books = books.map(bookToSync);
  if (positions.length) changes.positions = positions.map(positionToSync);
  if (annotations.length) changes.annotations = annotations.map(annotationToSync);
  if (events.length) changes.events = events.map(eventToSync);
  if (settings.length) changes.settings = settings.map(settingToSync);
  if (cards.length) changes.cards = cards.map(cardToSync);
  if (reflections.length) changes.reflections = reflections.map(reflectionToSync);
  const count = books.length + positions.length + annotations.length + events.length + settings.length + cards.length + reflections.length;
  const full = [books, positions, annotations, events, settings, cards, reflections].some((rows) => rows.length >= limit);
  return { changes, pushed, count, full };
}

async function clearDirty(db: GeodoDb, pushed: Pushed): Promise<void> {
  for (const [id, h] of pushed.books) await db.books.where("id").equals(id).and((r) => r.hlc === h).modify({ dirty: 0 });
  for (const [key, h] of pushed.positions) {
    const [bookId, deviceId] = JSON.parse(key) as [string, string];
    await db.positions.where("[bookId+deviceId]").equals([bookId, deviceId]).and((r) => r.hlc === h).modify({ dirty: 0 });
  }
  for (const [id, h] of pushed.annotations) await db.annotations.where("id").equals(id).and((r) => r.hlc === h).modify({ dirty: 0 });
  for (const [key, h] of pushed.settings) await db.settings.where("key").equals(key).and((r) => r.hlc === h).modify({ dirty: 0 });
  for (const [id, h] of pushed.cards) await db.cards.where("id").equals(id).and((r) => r.hlc === h).modify({ dirty: 0 });
  for (const [id, h] of pushed.reflections) await db.reflections.where("id").equals(id).and((r) => r.hlc === h).modify({ dirty: 0 });
  if (pushed.events.length) await db.events.where("id").anyOf(pushed.events).modify({ dirty: 0 });
}

/** Whole-record last-writer-wins by hlc. Returns the number of records applied. */
async function applyLww<R extends { hlc: string }, L extends { hlc: string }>(
  remote: readonly R[] | undefined,
  receive: (hlc: string) => string,
  getLocal: (r: R) => Promise<L | undefined>,
  put: (r: R, local: L | undefined) => Promise<unknown>,
): Promise<number> {
  let applied = 0;
  for (const r of remote ?? []) {
    receive(r.hlc);
    const local = await getLocal(r);
    if (local && local.hlc >= r.hlc) continue;
    await put(r, local);
    applied++;
  }
  return applied;
}

async function applyRemote(db: GeodoDb, changes: SyncChanges, receive: (hlc: string) => string): Promise<number> {
  let n = 0;
  n += await applyLww(changes.books, receive, (r) => db.books.get(r.id), (r, l) => db.books.put(bookFromSync(r, l)));
  n += await applyLww(
    changes.positions,
    receive,
    (r) => db.positions.get([r.bookId, r.deviceId]),
    (r) => db.positions.put(positionFromSync(r)),
  );
  n += await applyLww(changes.annotations, receive, (r) => db.annotations.get(r.id), (r) => db.annotations.put(annotationFromSync(r)));
  n += await applyLww(changes.settings, receive, (r) => db.settings.get(r.key), (r) => db.settings.put(settingFromSync(r)));
  n += await applyLww(changes.cards, receive, (r) => db.cards.get(r.id), (r) => db.cards.put(cardFromSync(r)));
  n += await applyLww(changes.reflections, receive, (r) => db.reflections.get(r.id), (r, l) => db.reflections.put(reflectionFromSync(r, l)));
  for (const e of changes.events ?? []) {
    if (e.deleted) {
      // Withdrawn on the server: drop the local copy so stats and streaks recompute without it.
      if (await db.events.get(e.id)) {
        await db.events.delete(e.id);
        n++;
      }
      continue;
    }
    if (!(await db.events.get(e.id))) {
      await db.events.add(eventFromSync(e));
      n++;
    }
  }
  return n;
}

export async function getCursor(db: GeodoDb = defaultDb): Promise<string | null> {
  return ((await db.meta.get(CURSOR_KEY))?.value as string | undefined) ?? null;
}

/** Forgets the cursor and flags every record dirty so a new account receives the full local state. */
export async function resetSyncState(db: GeodoDb = defaultDb): Promise<void> {
  await db.transaction("rw", [db.meta, db.books, db.positions, db.annotations, db.events, db.settings, db.cards, db.reflections], async () => {
    await db.meta.delete(CURSOR_KEY);
    await db.books.toCollection().modify({ dirty: 1 });
    await db.positions.toCollection().modify({ dirty: 1 });
    await db.annotations.toCollection().modify({ dirty: 1 });
    await db.events.toCollection().modify({ dirty: 1 });
    await db.settings.toCollection().modify({ dirty: 1 });
    await db.cards.toCollection().modify({ dirty: 1 });
    await db.reflections.toCollection().modify({ dirty: 1 });
  });
}

/** Runs push/pull rounds until nothing is left to send and the server has no more to give. */
export async function syncCycle(deps: SyncDeps): Promise<Result<SyncSummary>> {
  const db = deps.db ?? defaultDb;
  const receive = deps.receive ?? clock.receive;
  const batch = deps.pushBatch ?? PUSH_BATCH;
  const summary: SyncSummary = { rounds: 0, pushed: 0, pulled: 0 };
  for (let round = 0; round < MAX_ROUNDS; round++) {
    const cursor = await getCursor(db);
    const { changes, pushed, count, full } = await collectDirty(db, batch);
    const res = await deps.sync({
      protocol: SYNC_PROTOCOL_VERSION,
      deviceId: deps.deviceId,
      cursor,
      changes,
      limit: 500,
    });
    if (!res.ok) return res;
    summary.rounds++;
    summary.pushed += count;
    const { value } = res;
    await db.transaction("rw", [db.meta, db.books, db.positions, db.annotations, db.events, db.settings, db.cards, db.reflections], async () => {
      await clearDirty(db, pushed);
      summary.pulled += await applyRemote(db, value.changes, receive);
      await db.meta.put({ key: CURSOR_KEY, value: value.cursor });
    });
    if (!value.hasMore && !full) return { ok: true, value: summary };
  }
  return { ok: true, value: summary };
}

export type { ApiError };
