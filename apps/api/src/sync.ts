import {
  annotations,
  books,
  cards,
  devices,
  events,
  readingPositions,
  reflections,
  settings,
  type Annotation,
  type Book,
  type Card,
  type Database,
  type GeodoEvent,
  type ReadingPosition,
  type Reflection,
  type Setting,
} from "@geodo/db";
import type {
  SyncAnnotation,
  SyncBook,
  SyncCard,
  SyncChanges,
  SyncEvent,
  SyncPosition,
  SyncReflection,
  SyncResponse,
  SyncSetting,
} from "@geodo/client";
import { and, asc, eq, gt, inArray, ne, sql } from "drizzle-orm";
import { Hono } from "hono";
import { z } from "zod";
import type { AppEnv } from "./auth.js";
import { HttpError } from "./http.js";
import { SHA256_RE, storageKey } from "./storage.js";

const DEFAULT_LIMIT = 500;
const MAX_LIMIT = 2000;
const MAX_RECORDS = 5000;
const SYNC_LOCK = 7002;

const uuid = z.string().regex(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i).transform((s) => s.toLowerCase());
const hlc = z.string().min(1).max(128);
const iso = z.string().max(40).refine((s) => !Number.isNaN(Date.parse(s)), "invalid date");
const nullableText = (max: number) => z.string().max(max).nullable();

const bookSchema = z.object({
  id: uuid,
  sha256: z.string().regex(SHA256_RE),
  title: z.string().min(1).max(1000),
  author: nullableText(1000),
  language: nullableText(35),
  format: z.enum(["epub", "mobi", "azw3", "fb2", "cbz", "pdf"]),
  size: z.number().int().min(0).max(Number.MAX_SAFE_INTEGER),
  coverSha256: z.string().regex(SHA256_RE).nullable(),
  addedAt: iso,
  hlc,
  deletedAt: iso.nullable(),
});

const positionSchema = z.object({
  bookId: uuid,
  deviceId: uuid,
  cfi: z.string().max(4096),
  progress: z.number().min(0).max(1),
  snippet: nullableText(4096),
  chapter: nullableText(1000),
  hlc,
  updatedAt: iso,
});

const annotationSchema = z.object({
  id: uuid,
  bookId: uuid,
  kind: z.enum(["highlight", "note"]),
  cfiRange: z.string().max(4096),
  color: z.enum(["yellow", "teal", "amber", "coral"]),
  text: z.string().max(100_000),
  note: nullableText(100_000),
  createdAt: iso,
  hlc,
  deletedAt: iso.nullable(),
});

const eventSchema = z.object({
  id: uuid,
  type: z.string().min(1).max(200),
  payload: z.record(z.string(), z.unknown()),
  at: z.number().int().min(0).max(8.64e15),
  deviceId: uuid,
});

const settingSchema = z.object({ key: z.string().min(1).max(200), value: z.json(), hlc });

const reflectionSchema = z.object({
  id: uuid,
  sourceType: z.enum(["book", "article", "video", "other"]),
  sourceId: uuid.nullable(),
  sourceTitle: z.string().max(1000),
  prompt: z.enum(["recall", "feynman", "free"]),
  text: z.string().max(200_000),
  inputMode: z.enum(["text", "voice"]),
  audioSeconds: z.number().int().min(0).max(86_400 * 10).nullable(),
  createdAt: iso,
  status: z.enum(["pending", "crystallized"]),
  crystal: z.json().nullable(),
  crystallizedAt: iso.nullable(),
  hlc,
  deletedAt: iso.nullable(),
});

const cardSchema = z.object({
  id: uuid,
  reflectionId: uuid.nullable(),
  front: z.string().max(10_000),
  back: z.string().max(10_000),
  fsrs: z.record(z.string(), z.json()),
  due: iso,
  createdAt: iso,
  hlc,
  deletedAt: iso.nullable(),
});

const list = <T extends z.ZodType>(item: T) => z.array(item).max(MAX_RECORDS).optional();

const requestSchema = z.object({
  protocol: z.number(),
  deviceId: uuid,
  cursor: z.string().regex(/^\d{1,18}$/).nullable(),
  changes: z
    .object({
      books: list(bookSchema),
      positions: list(positionSchema),
      annotations: list(annotationSchema),
      events: list(eventSchema),
      settings: list(settingSchema),
      reflections: list(reflectionSchema),
      cards: list(cardSchema),
    })
    .default({}),
  limit: z.number().int().min(1).optional(),
});

const bookOut = (b: Book): SyncBook => ({
  id: b.id,
  sha256: b.sha256,
  title: b.title,
  author: b.author,
  language: b.language,
  format: b.format,
  size: b.size,
  coverSha256: b.coverSha256,
  addedAt: b.addedAt.toISOString(),
  hlc: b.hlc,
  deletedAt: b.deletedAt?.toISOString() ?? null,
});

const positionOut = (p: ReadingPosition): SyncPosition => ({
  bookId: p.bookId,
  deviceId: p.deviceId,
  cfi: p.cfi,
  progress: p.progress,
  snippet: p.textSnippet,
  chapter: p.chapter,
  hlc: p.hlc,
  updatedAt: p.updatedAt.toISOString(),
});

const annotationOut = (a: Annotation): SyncAnnotation => ({
  id: a.id,
  bookId: a.bookId,
  kind: a.kind,
  cfiRange: a.cfiRange,
  color: a.color as SyncAnnotation["color"],
  text: a.text,
  note: a.note,
  createdAt: a.createdAt.toISOString(),
  hlc: a.hlc,
  deletedAt: a.deletedAt?.toISOString() ?? null,
});

export const reflectionOut = (r: Reflection): SyncReflection => ({
  id: r.id,
  sourceType: r.sourceType as SyncReflection["sourceType"],
  sourceId: r.sourceId,
  sourceTitle: r.sourceTitle,
  prompt: r.prompt as SyncReflection["prompt"],
  text: r.text,
  inputMode: r.inputMode as SyncReflection["inputMode"],
  audioSeconds: r.audioSeconds,
  createdAt: r.createdAt.toISOString(),
  status: r.status as SyncReflection["status"],
  crystal: r.crystal ?? null,
  crystallizedAt: r.crystallizedAt?.toISOString() ?? null,
  hlc: r.hlc,
  deletedAt: r.deletedAt?.toISOString() ?? null,
});

export const cardOut = (k: Card): SyncCard => ({
  id: k.id,
  reflectionId: k.reflectionId,
  front: k.front,
  back: k.back,
  fsrs: k.fsrs,
  due: k.due.toISOString(),
  createdAt: k.createdAt.toISOString(),
  hlc: k.hlc,
  deletedAt: k.deletedAt?.toISOString() ?? null,
});

const eventOut = (e: GeodoEvent): SyncEvent => ({
  id: e.id,
  type: e.type,
  payload: e.payload,
  at: e.occurredAt.getTime(),
  deviceId: e.deviceId ?? "",
  ...(e.deletedAt ? { deleted: true } : {}),
});

const settingOut = (s: Setting): SyncSetting => ({ key: s.key, value: s.value, hlc: s.hlc });

const c = (col: unknown) => sql`${col} collate "C"`;
const wins = (stored: unknown, incoming: string) => sql`${c(stored)} < ${c(sql`${incoming}::text`)}`;
const nextSeq = sql`nextval('sync_seq')`;
const date = (s: string) => new Date(s);

type Tx = Parameters<Parameters<Database["transaction"]>[0]>[0];
type Row =
  | { seq: number; entity: "book"; value: SyncBook }
  | { seq: number; entity: "position"; value: SyncPosition }
  | { seq: number; entity: "annotation"; value: SyncAnnotation }
  | { seq: number; entity: "event"; value: SyncEvent }
  | { seq: number; entity: "setting"; value: SyncSetting }
  | { seq: number; entity: "reflection"; value: SyncReflection }
  | { seq: number; entity: "card"; value: SyncCard };

async function applyChanges(tx: Tx, userId: string, deviceId: string, changes: z.infer<typeof requestSchema>["changes"]) {
  let accepted = 0;
  const superseded: Required<SyncChanges> = { books: [], positions: [], annotations: [], events: [], settings: [], reflections: [], cards: [] };

  const incomingBooks = changes.books ?? [];
  const incomingPositions = changes.positions ?? [];
  const incomingAnnotations = changes.annotations ?? [];

  if (incomingPositions.some((p) => p.deviceId !== deviceId)) throw new HttpError(403, "foreign_device_position");

  for (const b of incomingBooks) {
    const [dup] = await tx.select({ id: books.id }).from(books).where(and(eq(books.sha256, b.sha256), ne(books.id, b.id))).limit(1);
    if (dup) continue;
    const values = {
      sha256: b.sha256,
      title: b.title,
      author: b.author,
      language: b.language,
      format: b.format,
      size: b.size,
      coverSha256: b.coverSha256,
      storageKey: storageKey(b.sha256),
      addedAt: date(b.addedAt),
      hlc: b.hlc,
      deletedAt: b.deletedAt ? date(b.deletedAt) : null,
    };
    const won = await tx
      .insert(books)
      .values({ id: b.id, ...values })
      .onConflictDoUpdate({
        target: books.id,
        set: { ...values, updatedAt: sql`now()`, seq: nextSeq },
        setWhere: wins(books.hlc, b.hlc),
      })
      .returning({ id: books.id });
    if (won.length) accepted++;
    else {
      const [stored] = await tx.select().from(books).where(eq(books.id, b.id));
      if (stored && stored.hlc > b.hlc) superseded.books.push(bookOut(stored));
    }
  }

  const knownBooks = new Set<string>();
  const wanted = [...new Set([...incomingPositions.map((p) => p.bookId), ...incomingAnnotations.map((a) => a.bookId)])];
  if (wanted.length) {
    for (const r of await tx.select({ id: books.id }).from(books).where(inArray(books.id, wanted))) knownBooks.add(r.id);
  }

  for (const p of incomingPositions) {
    if (!knownBooks.has(p.bookId)) continue;
    const values = {
      cfi: p.cfi,
      progress: p.progress,
      textSnippet: p.snippet,
      chapter: p.chapter,
      hlc: p.hlc,
      updatedAt: date(p.updatedAt),
    };
    const won = await tx
      .insert(readingPositions)
      .values({ bookId: p.bookId, deviceId, ...values })
      .onConflictDoUpdate({
        target: [readingPositions.bookId, readingPositions.deviceId],
        set: { ...values, seq: nextSeq },
        setWhere: wins(readingPositions.hlc, p.hlc),
      })
      .returning({ id: readingPositions.bookId });
    if (won.length) accepted++;
    else {
      const [stored] = await tx
        .select()
        .from(readingPositions)
        .where(and(eq(readingPositions.bookId, p.bookId), eq(readingPositions.deviceId, deviceId)));
      if (stored && stored.hlc > p.hlc) superseded.positions.push(positionOut(stored));
    }
  }

  for (const a of incomingAnnotations) {
    if (!knownBooks.has(a.bookId)) continue;
    const values = {
      bookId: a.bookId,
      kind: a.kind,
      cfiRange: a.cfiRange,
      color: a.color,
      text: a.text,
      note: a.note,
      hlc: a.hlc,
      createdAt: date(a.createdAt),
      deletedAt: a.deletedAt ? date(a.deletedAt) : null,
    };
    const won = await tx
      .insert(annotations)
      .values({ id: a.id, ...values })
      .onConflictDoUpdate({
        target: annotations.id,
        set: { ...values, updatedAt: sql`now()`, seq: nextSeq },
        setWhere: wins(annotations.hlc, a.hlc),
      })
      .returning({ id: annotations.id });
    if (won.length) accepted++;
    else {
      const [stored] = await tx.select().from(annotations).where(eq(annotations.id, a.id));
      if (stored && stored.hlc > a.hlc) superseded.annotations.push(annotationOut(stored));
    }
  }

  for (const s of changes.settings ?? []) {
    const won = await tx
      .insert(settings)
      .values({ userId, key: s.key, value: s.value, hlc: s.hlc })
      .onConflictDoUpdate({
        target: [settings.userId, settings.key],
        set: { value: s.value, hlc: s.hlc, seq: nextSeq },
        setWhere: wins(settings.hlc, s.hlc),
      })
      .returning({ key: settings.key });
    if (won.length) accepted++;
    else {
      const [stored] = await tx.select().from(settings).where(and(eq(settings.userId, userId), eq(settings.key, s.key)));
      if (stored && stored.hlc > s.hlc) superseded.settings.push(settingOut(stored));
    }
  }

  for (const r of changes.reflections ?? []) {
    const values = {
      sourceType: r.sourceType,
      sourceId: r.sourceId,
      sourceTitle: r.sourceTitle,
      prompt: r.prompt,
      text: r.text,
      inputMode: r.inputMode,
      audioSeconds: r.audioSeconds,
      createdAt: date(r.createdAt),
      status: r.status,
      crystal: r.crystal,
      crystallizedAt: r.crystallizedAt ? date(r.crystallizedAt) : null,
      hlc: r.hlc,
      deletedAt: r.deletedAt ? date(r.deletedAt) : null,
    };
    const won = await tx
      .insert(reflections)
      .values({ id: r.id, ...values })
      .onConflictDoUpdate({
        target: reflections.id,
        set: { ...values, updatedAt: sql`now()`, seq: nextSeq },
        setWhere: wins(reflections.hlc, r.hlc),
      })
      .returning({ id: reflections.id });
    if (won.length) accepted++;
    else {
      const [stored] = await tx.select().from(reflections).where(eq(reflections.id, r.id));
      if (stored && stored.hlc > r.hlc) superseded.reflections.push(reflectionOut(stored));
    }
  }

  for (const k of changes.cards ?? []) {
    const values = {
      reflectionId: k.reflectionId,
      front: k.front,
      back: k.back,
      fsrs: k.fsrs,
      due: date(k.due),
      createdAt: date(k.createdAt),
      hlc: k.hlc,
      deletedAt: k.deletedAt ? date(k.deletedAt) : null,
    };
    const won = await tx
      .insert(cards)
      .values({ id: k.id, ...values })
      .onConflictDoUpdate({
        target: cards.id,
        set: { ...values, updatedAt: sql`now()`, seq: nextSeq },
        setWhere: wins(cards.hlc, k.hlc),
      })
      .returning({ id: cards.id });
    if (won.length) accepted++;
    else {
      const [stored] = await tx.select().from(cards).where(eq(cards.id, k.id));
      if (stored && stored.hlc > k.hlc) superseded.cards.push(cardOut(stored));
    }
  }

  const incomingEvents = changes.events ?? [];
  if (incomingEvents.length) {
    const ids = [...new Set(incomingEvents.map((e) => e.deviceId))];
    const known = new Set(
      (await tx.select({ id: devices.id }).from(devices).where(and(eq(devices.userId, userId), inArray(devices.id, ids)))).map((d) => d.id),
    );
    for (const e of incomingEvents) {
      const inserted = await tx
        .insert(events)
        .values({
          id: e.id,
          type: e.type,
          payload: e.payload,
          occurredAt: new Date(e.at),
          deviceId: known.has(e.deviceId) ? e.deviceId : deviceId,
        })
        .onConflictDoNothing({ target: events.id })
        .returning({ id: events.id });
      if (inserted.length) accepted++;
    }
  }

  const supersededCount = Object.values(superseded).reduce((n, arr) => n + arr.length, 0);
  return { accepted, supersededCount, superseded };
}

async function pull(tx: Tx, userId: string, cursor: number, limit: number) {
  const take = limit + 1;
  const [bs, ps, as, es, ss, rs, cs] = await Promise.all([
    tx.select().from(books).where(gt(books.seq, cursor)).orderBy(asc(books.seq)).limit(take),
    tx.select().from(readingPositions).where(gt(readingPositions.seq, cursor)).orderBy(asc(readingPositions.seq)).limit(take),
    tx.select().from(annotations).where(gt(annotations.seq, cursor)).orderBy(asc(annotations.seq)).limit(take),
    tx.select().from(events).where(gt(events.seq, cursor)).orderBy(asc(events.seq)).limit(take),
    tx.select().from(settings).where(and(eq(settings.userId, userId), gt(settings.seq, cursor))).orderBy(asc(settings.seq)).limit(take),
    tx.select().from(reflections).where(gt(reflections.seq, cursor)).orderBy(asc(reflections.seq)).limit(take),
    tx.select().from(cards).where(gt(cards.seq, cursor)).orderBy(asc(cards.seq)).limit(take),
  ]);
  const rows: Row[] = [
    ...bs.map((r): Row => ({ seq: r.seq, entity: "book", value: bookOut(r) })),
    ...ps.map((r): Row => ({ seq: r.seq, entity: "position", value: positionOut(r) })),
    ...as.map((r): Row => ({ seq: r.seq, entity: "annotation", value: annotationOut(r) })),
    ...es.map((r): Row => ({ seq: r.seq, entity: "event", value: eventOut(r) })),
    ...ss.map((r): Row => ({ seq: r.seq, entity: "setting", value: settingOut(r) })),
    ...rs.map((r): Row => ({ seq: r.seq, entity: "reflection", value: reflectionOut(r) })),
    ...cs.map((r): Row => ({ seq: r.seq, entity: "card", value: cardOut(r) })),
  ].sort((a, b) => a.seq - b.seq);
  return { page: rows.slice(0, limit), hasMore: rows.length > limit };
}

async function currentMax(tx: Tx, userId: string): Promise<number> {
  const result = await tx.execute(sql`
    select greatest(
      coalesce((select max(seq) from books), 0),
      coalesce((select max(seq) from reading_positions), 0),
      coalesce((select max(seq) from annotations), 0),
      coalesce((select max(seq) from events), 0),
      coalesce((select max(seq) from reflections), 0),
      coalesce((select max(seq) from cards), 0),
      coalesce((select max(seq) from settings where user_id = ${userId}), 0)
    )::text as max`);
  return Number((result.rows[0] as { max: string }).max);
}

export function createSyncRouter(db: Database) {
  const router = new Hono<AppEnv>();

  router.post("/", async (c) => {
    let raw: unknown;
    try {
      raw = await c.req.json();
    } catch {
      throw new HttpError(400, "invalid_json");
    }
    if (raw && typeof raw === "object" && (raw as { protocol?: unknown }).protocol !== 1) {
      throw new HttpError(400, "protocol_mismatch", { supported: 1 });
    }
    const parsed = requestSchema.safeParse(raw);
    if (!parsed.success) throw new HttpError(400, "invalid_body", { issues: parsed.error.issues.slice(0, 5).map((i) => `${i.path.join(".")}: ${i.message}`) });
    const req = parsed.data;
    const auth = c.get("auth");
    if (req.deviceId !== auth.deviceId) throw new HttpError(403, "device_mismatch");
    const limit = Math.min(req.limit ?? DEFAULT_LIMIT, MAX_LIMIT);

    const response = await db.transaction(async (tx): Promise<SyncResponse> => {
      await tx.execute(sql`select pg_advisory_xact_lock(${SYNC_LOCK})`);
      const { accepted, supersededCount, superseded } = await applyChanges(tx, auth.userId, auth.deviceId, req.changes);
      const requestCursor = req.cursor === null ? 0 : Number(req.cursor);
      const { page, hasMore } = await pull(tx, auth.userId, requestCursor, limit);

      const changes: Required<SyncChanges> = { books: [], positions: [], annotations: [], events: [], settings: [], reflections: [], cards: [] };
      for (const r of page) {
        if (r.entity === "book") changes.books.push(r.value);
        else if (r.entity === "position") changes.positions.push(r.value);
        else if (r.entity === "annotation") changes.annotations.push(r.value);
        else if (r.entity === "event") changes.events.push(r.value);
        else if (r.entity === "setting") changes.settings.push(r.value);
        else if (r.entity === "reflection") changes.reflections.push(r.value);
        else changes.cards.push(r.value);
      }
      const merge = <T>(into: T[], extra: T[], key: (v: T) => string) => {
        const seen = new Set(into.map(key));
        for (const v of extra) if (!seen.has(key(v))) into.push(v);
      };
      merge(changes.books, superseded.books, (v) => v.id);
      merge(changes.positions, superseded.positions, (v) => `${v.bookId}:${v.deviceId}`);
      merge(changes.annotations, superseded.annotations, (v) => v.id);
      merge(changes.settings, superseded.settings, (v) => v.key);
      merge(changes.reflections, superseded.reflections, (v) => v.id);
      merge(changes.cards, superseded.cards, (v) => v.id);

      const last = page.at(-1);
      const cursor = last ? last.seq : req.cursor === null ? await currentMax(tx, auth.userId) : requestCursor;
      const out: SyncChanges = {};
      for (const [k, v] of Object.entries(changes)) if (v.length) (out as Record<string, unknown>)[k] = v;
      return {
        accepted,
        superseded: supersededCount,
        changes: out,
        cursor: String(cursor),
        hasMore,
        serverTime: new Date().toISOString(),
      };
    });
    return c.json(response);
  });

  return router;
}
