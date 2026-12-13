import { createHash } from "node:crypto";
import { Readable } from "node:stream";
import { Hono } from "hono";
import type { AppEnv } from "./auth.js";
import { HttpError, hashStream, measure, readHead, sniffContentType, toWeb } from "./http.js";
import { SHA256_RE, type FileStorage } from "./storage.js";

const CONTENT_RANGE_RE = /^bytes (\d+)-(\d+)\/(\d+)$/;

export function parseRange(header: string, size: number): { start: number; end: number } | null {
  const m = /^bytes=(\d*)-(\d*)$/.exec(header.trim());
  if (!m || (m[1] === "" && m[2] === "")) return null;
  let start: number;
  let end: number;
  if (m[1] === "") {
    const n = Number(m[2]);
    if (n === 0) return null;
    start = Math.max(0, size - n);
    end = size - 1;
  } else {
    start = Number(m[1]);
    end = m[2] === "" ? size - 1 : Math.min(Number(m[2]), size - 1);
  }
  if (!Number.isSafeInteger(start) || start >= size || start > end) return null;
  return { start, end };
}

export function createFileService(storage: FileStorage, maxBytes: number) {
  const busy = new Set<string>();

  async function exclusive<T>(sha: string, fn: () => Promise<T>): Promise<T> {
    if (busy.has(sha)) throw new HttpError(409, "upload_in_progress");
    busy.add(sha);
    try {
      return await fn();
    } finally {
      busy.delete(sha);
    }
  }

  async function putWhole(sha: string, body: AsyncIterable<Uint8Array>, limit = maxBytes) {
    return exclusive(sha, async () => {
      const hasher = createHash("sha256");
      let size = 0;
      const source = Readable.from(
        measure(
          body,
          limit,
          (c) => {
            hasher.update(c);
            size += c.length;
          },
          () => new HttpError(413, "too_large"),
        ),
      );
      try {
        await storage.writeTemp(sha, source, false);
      } catch (err) {
        await storage.discardTemp(sha);
        throw err;
      }
      if (hasher.digest("hex") !== sha) {
        await storage.discardTemp(sha);
        throw new HttpError(422, "hash_mismatch");
      }
      await storage.commit(sha);
      return size;
    });
  }

  return { putWhole, exclusive };
}

export type FileService = ReturnType<typeof createFileService>;

export function createFilesRouter(storage: FileStorage, service: FileService, maxBytes: number) {
  const router = new Hono<AppEnv>();

  router.use("/:sha/*", async (c, next) => {
    if (!SHA256_RE.test(c.req.param("sha") ?? "")) throw new HttpError(400, "invalid_sha256");
    await next();
  });
  router.use("/:sha", async (c, next) => {
    if (!SHA256_RE.test(c.req.param("sha") ?? "")) throw new HttpError(400, "invalid_sha256");
    await next();
  });

  router.on("HEAD", "/:sha", async (c) => {
    const size = await storage.size(c.req.param("sha"));
    if (size === null) return c.body(null, 404);
    return c.body(null, 200, {
      "Content-Length": String(size),
      "Accept-Ranges": "bytes",
      ETag: `"${c.req.param("sha")}"`,
    });
  });

  router.get("/:sha/upload-status", async (c) => {
    const sha = c.req.param("sha");
    const size = await storage.size(sha);
    if (size !== null) return c.json({ complete: true, offset: size, size });
    return c.json({ complete: false, offset: await storage.tempSize(sha) });
  });

  router.get("/:sha", async (c) => {
    const sha = c.req.param("sha");
    const size = await storage.size(sha);
    if (size === null) throw new HttpError(404, "not_found");
    const etag = `"${sha}"`;
    const head = await readHead(storage.open(sha, { start: 0, end: Math.max(0, Math.min(size, 64) - 1) }));
    const headers: Record<string, string> = {
      "Content-Type": sniffContentType(head),
      ETag: etag,
      "Cache-Control": "private, max-age=31536000, immutable",
      "Accept-Ranges": "bytes",
      "X-Content-Type-Options": "nosniff",
    };
    if (c.req.header("if-none-match")?.split(",").some((t) => t.trim() === etag)) {
      return c.body(null, 304, { ETag: etag, "Cache-Control": headers["Cache-Control"]! });
    }
    const rangeHeader = c.req.header("range");
    if (rangeHeader) {
      const r = parseRange(rangeHeader, size);
      if (!r) return c.body(null, 416, { "Content-Range": `bytes */${size}` });
      return new Response(toWeb(storage.open(sha, r)), {
        status: 206,
        headers: { ...headers, "Content-Range": `bytes ${r.start}-${r.end}/${size}`, "Content-Length": String(r.end - r.start + 1) },
      });
    }
    return new Response(toWeb(storage.open(sha)), { status: 200, headers: { ...headers, "Content-Length": String(size) } });
  });

  router.put("/:sha", async (c) => {
    const sha = c.req.param("sha");
    const existing = await storage.size(sha);
    if (existing !== null) return c.json({ sha256: sha, size: existing, created: false });
    const declared = Number(c.req.header("content-length") ?? 0);
    if (declared > maxBytes) throw new HttpError(413, "too_large");
    const body = c.req.raw.body;
    if (!body) throw new HttpError(400, "empty_body");
    const size = await service.putWhole(sha, Readable.fromWeb(body as never));
    return c.json({ sha256: sha, size, created: true }, 201);
  });

  router.patch("/:sha", async (c) => {
    const sha = c.req.param("sha");
    const m = CONTENT_RANGE_RE.exec(c.req.header("content-range") ?? "");
    if (!m) throw new HttpError(400, "invalid_content_range");
    const start = Number(m[1]);
    const end = Number(m[2]);
    const total = Number(m[3]);
    if (![start, end, total].every(Number.isSafeInteger) || start > end || end >= total) {
      throw new HttpError(400, "invalid_content_range");
    }
    if (total > maxBytes) throw new HttpError(413, "too_large");
    const existing = await storage.size(sha);
    if (existing !== null) return c.json({ complete: true, offset: existing });
    const body = c.req.raw.body;
    if (!body) throw new HttpError(400, "empty_body");
    const expected = end - start + 1;

    return service.exclusive(sha, async () => {
      if (start === 0) await storage.discardTemp(sha);
      const current = await storage.tempSize(sha);
      if (start !== current) {
        return c.json({ error: "offset_mismatch", offset: current }, 409, { "Upload-Offset": String(current) });
      }
      let received = 0;
      const source = Readable.from(
        measure(Readable.fromWeb(body as never), expected, (ch) => (received += ch.length), () => new HttpError(400, "chunk_too_large")),
      );
      await storage.writeTemp(sha, source, true);
      const offset = await storage.tempSize(sha);
      if (received !== expected) {
        return c.json({ error: "chunk_size_mismatch", offset }, 400, { "Upload-Offset": String(offset) });
      }
      if (offset < total) return c.json({ complete: false, offset }, 202, { "Upload-Offset": String(offset) });
      if (offset > total || (await hashStream(storage.openTemp(sha))) !== sha) {
        await storage.discardTemp(sha);
        throw new HttpError(422, "hash_mismatch");
      }
      await storage.commit(sha);
      return c.json({ complete: true, offset }, 201, { "Upload-Offset": String(offset) });
    });
  });

  return router;
}
