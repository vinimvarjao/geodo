import type { ApiError, GeodoClient, Result } from "@geodo/client";
import { sha256OfBlob } from "@geodo/client";
import { db } from "../../data/db";
import * as hlc from "../../data/hlc";
import type { Book } from "../../data/types";
import { tokenStore } from "../auth/session";
import { patchSyncState } from "./sync-store";

const UNSUPPORTED = new Set([404, 405, 501]);
let coverUnsupported = false;

const fail = (error: ApiError): Result<never> => ({ ok: false, error });

/** Uploads missing book files and covers, and fetches covers of remote books. */
export async function syncFiles(client: GeodoClient): Promise<Result<null>> {
  const books = (await db.books.toArray()).filter((b) => !b.deletedAt);
  try {
    for (const book of books) {
      if (book.syncState === "uploaded") continue;
      const file = await db.files.get(book.sha256);
      if (!file) continue;
      const exists = await client.files.exists(book.sha256);
      if (!exists.ok) return exists;
      if (!exists.value.exists) {
        const up = await client.files.upload(file.blob, book.sha256, (sent, total) =>
          patchSyncState({ transfer: { kind: "upload", bookId: book.id, title: book.title, sent, total } }),
        );
        if (!up.ok) return up;
      }
      await db.books.update(book.id, { syncState: "uploaded" });
    }
  } finally {
    patchSyncState({ transfer: null });
  }
  for (const book of books) {
    if (book.cover && !book.coverSha256 && !coverUnsupported) {
      const put = await client.books.putCover(book.id, book.cover);
      if (put.ok) {
        await db.books.update(book.id, { coverSha256: put.value.coverSha256, hlc: hlc.now(), updatedAt: Date.now(), dirty: 1 });
      } else if (UNSUPPORTED.has(put.error.status)) {
        coverUnsupported = true;
      } else if (put.error.kind === "network") {
        return put;
      }
    } else if (!book.cover && book.coverSha256) {
      const cover = await client.books.cover(book.id);
      if (cover.ok) await db.books.update(book.id, { cover: cover.value });
      else if (cover.error.kind === "network") return cover;
    }
  }
  return { ok: true, value: null };
}

/** Streams GET /files/:sha256 into the local files table, reporting progress and verifying the hash. */
export async function downloadBookFile(
  book: Pick<Book, "id" | "sha256" | "size" | "title">,
  baseUrl: string,
  onProgress?: (received: number, total: number) => void,
  signal?: AbortSignal,
): Promise<Result<null>> {
  if (await db.files.get(book.sha256)) return { ok: true, value: null };
  const token = await tokenStore.get();
  let res: Response;
  try {
    res = await fetch(`${baseUrl.replace(/\/+$/, "")}/files/${book.sha256}`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
      signal,
    });
  } catch (err) {
    const aborted = err instanceof Error && err.name === "AbortError";
    return fail({ kind: aborted ? "aborted" : "network", status: 0, code: aborted ? "aborted" : "network_error" });
  }
  if (!res.ok) return fail({ kind: "http", status: res.status, code: `http_${res.status}` });
  const total = Number(res.headers.get("content-length")) || book.size;
  const chunks: Uint8Array<ArrayBuffer>[] = [];
  let received = 0;
  try {
    if (res.body) {
      const reader = res.body.getReader();
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        chunks.push(value as Uint8Array<ArrayBuffer>);
        received += value.byteLength;
        onProgress?.(received, total);
      }
    } else {
      chunks.push(new Uint8Array(await res.arrayBuffer()));
      onProgress?.(total, total);
    }
  } catch (err) {
    const aborted = err instanceof Error && err.name === "AbortError";
    return fail({ kind: aborted ? "aborted" : "network", status: 0, code: aborted ? "aborted" : "network_error" });
  }
  const blob = new Blob(chunks);
  if ((await sha256OfBlob(blob)) !== book.sha256) return fail({ kind: "http", status: 0, code: "hash_mismatch" });
  await db.files.put({ sha256: book.sha256, blob });
  await db.books.update(book.id, { syncState: "uploaded" });
  return { ok: true, value: null };
}
