import { books, type Book, type Database } from "@geodo/db";
import { and, eq, gt, isNull, ne, sql } from "drizzle-orm";
import { Hono } from "hono";
import { Readable } from "node:stream";
import type { AppEnv } from "./auth.js";
import type { FileService } from "./files.js";
import { HttpError, readHead, sha256Hex, sniffContentType, toWeb } from "./http.js";
import { SHA256_RE, storageKey, type FileStorage } from "./storage.js";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const FORMATS = ["epub", "mobi", "azw3", "fb2", "cbz", "pdf"] as const;
const COVER_MAX = 2 * 1024 * 1024;
const COVER_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);
const HLC_MAX = 128;

const serialize = (b: Book) => ({
  id: b.id,
  sha256: b.sha256,
  title: b.title,
  author: b.author,
  language: b.language,
  format: b.format,
  size: b.size,
  coverSha256: b.coverSha256,
  hlc: b.hlc,
  createdAt: b.createdAt.toISOString(),
  updatedAt: b.updatedAt.toISOString(),
  deletedAt: b.deletedAt?.toISOString() ?? null,
});

const optStr = (v: unknown, max: number): string | null => {
  if (v === undefined || v === null || v === "") return null;
  if (typeof v !== "string" || v.length > max) throw new HttpError(400, "invalid_body");
  return v;
};

const hlcRank = (col: unknown) => sql`${col} collate "C"`;

export function createBooksRouter(db: Database, storage: FileStorage, files: FileService) {
  const router = new Hono<AppEnv>();

  router.use("/:id/*", async (c, next) => {
    if (!UUID_RE.test(c.req.param("id") ?? "")) throw new HttpError(400, "invalid_id");
    await next();
  });
  router.use("/:id", async (c, next) => {
    if (!UUID_RE.test(c.req.param("id") ?? "")) throw new HttpError(400, "invalid_id");
    await next();
  });

  router.get("/", async (c) => {
    const since = c.req.query("updated_since");
    const conds = [];
    if (c.req.query("include_deleted") !== "true") conds.push(isNull(books.deletedAt));
    if (since) {
      const d = new Date(since);
      if (Number.isNaN(d.getTime())) throw new HttpError(400, "invalid_updated_since");
      conds.push(gt(books.updatedAt, d));
    }
    const rows = await db.select().from(books).where(and(...conds)).orderBy(books.updatedAt);
    return c.json({ books: rows.map(serialize), serverTime: new Date().toISOString() });
  });

  router.put("/:id", async (c) => {
    const id = c.req.param("id").toLowerCase();
    let body: Record<string, unknown>;
    try {
      body = (await c.req.json()) as Record<string, unknown>;
    } catch {
      throw new HttpError(400, "invalid_json");
    }
    if (!body || typeof body !== "object") throw new HttpError(400, "invalid_body");
    const title = optStr(body.title, 1000);
    const sha = body.sha256;
    const hlc = body.hlc;
    const size = body.size;
    if (!title) throw new HttpError(400, "invalid_title");
    if (typeof sha !== "string" || !SHA256_RE.test(sha)) throw new HttpError(400, "invalid_sha256");
    if (typeof hlc !== "string" || hlc.length === 0 || hlc.length > HLC_MAX) throw new HttpError(400, "invalid_hlc");
    if (typeof size !== "number" || !Number.isSafeInteger(size) || size < 0) throw new HttpError(400, "invalid_size");
    if (!FORMATS.includes(body.format as never)) throw new HttpError(400, "invalid_format");
    const format = body.format as (typeof FORMATS)[number];
    const author = optStr(body.author, 1000);
    const language = optStr(body.language, 35);

    const [dup] = await db
      .select({ id: books.id })
      .from(books)
      .where(and(eq(books.sha256, sha), ne(books.id, id)))
      .limit(1);
    if (dup) throw new HttpError(409, "duplicate_sha256", { existingId: dup.id });

    await db
      .insert(books)
      .values({ id, sha256: sha, title, author, language, format, size, hlc, storageKey: storageKey(sha) })
      .onConflictDoUpdate({
        target: books.id,
        set: {
          sha256: sha,
          title,
          author,
          language,
          format,
          size,
          hlc,
          storageKey: storageKey(sha),
          deletedAt: null,
          updatedAt: sql`now()`,
          seq: sql`nextval('sync_seq')`,
        },
        setWhere: sql`${hlcRank(books.hlc)} < ${hlcRank(sql`${hlc}::text`)}`,
      });
    const [row] = await db.select().from(books).where(eq(books.id, id)).limit(1);
    return c.json({ book: serialize(row!), applied: row!.hlc === hlc });
  });

  router.delete("/:id", async (c) => {
    const id = c.req.param("id").toLowerCase();
    const hlc = c.req.query("hlc");
    if (!hlc || hlc.length > HLC_MAX) throw new HttpError(400, "invalid_hlc");
    const [existing] = await db.select().from(books).where(eq(books.id, id)).limit(1);
    if (!existing) throw new HttpError(404, "not_found");
    await db
      .update(books)
      .set({ deletedAt: sql`now()`, hlc, updatedAt: sql`now()`, seq: sql`nextval('sync_seq')` })
      .where(and(eq(books.id, id), sql`${hlcRank(books.hlc)} < ${hlcRank(sql`${hlc}::text`)}`));
    const [row] = await db.select().from(books).where(eq(books.id, id)).limit(1);
    return c.json({ book: serialize(row!), applied: row!.hlc === hlc });
  });

  router.put("/:id/cover", async (c) => {
    const id = c.req.param("id").toLowerCase();
    const [book] = await db.select().from(books).where(eq(books.id, id)).limit(1);
    if (!book) throw new HttpError(404, "not_found");
    const declared = Number(c.req.header("content-length") ?? 0);
    if (declared > COVER_MAX) throw new HttpError(413, "too_large");
    const data = new Uint8Array(await c.req.arrayBuffer());
    if (data.length === 0) throw new HttpError(400, "empty_body");
    if (data.length > COVER_MAX) throw new HttpError(413, "too_large");
    if (!COVER_TYPES.has(sniffContentType(data))) throw new HttpError(415, "unsupported_image");
    const sha = sha256Hex(data);
    if ((await storage.size(sha)) === null) await files.putWhole(sha, Readable.from([data]), COVER_MAX);
    await db.update(books).set({ coverSha256: sha, updatedAt: sql`now()`, seq: sql`nextval('sync_seq')` }).where(eq(books.id, id));
    return c.json({ coverSha256: sha, size: data.length });
  });

  router.get("/:id/cover", async (c) => {
    const [book] = await db.select().from(books).where(eq(books.id, c.req.param("id").toLowerCase())).limit(1);
    const sha = book?.coverSha256;
    if (!book || book.deletedAt || !sha) throw new HttpError(404, "not_found");
    const size = await storage.size(sha);
    if (size === null) throw new HttpError(404, "not_found");
    const type = sniffContentType(await readHead(storage.open(sha, { start: 0, end: Math.max(0, Math.min(size, 64) - 1) })));
    return new Response(toWeb(storage.open(sha)), {
      headers: {
        "Content-Type": type,
        "Content-Length": String(size),
        ETag: `"${sha}"`,
        "Cache-Control": "private, max-age=31536000, immutable",
        "X-Content-Type-Options": "nosniff",
      },
    });
  });

  return router;
}
