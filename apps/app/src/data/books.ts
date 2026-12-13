import { detectFormat, readMetadata, type BookFormat, type BookMeta } from "@geodo/reader";
import { bookIdFromSha256 } from "./book-id";
import { db } from "./db";
import { getDeviceId } from "./device";
import * as hlc from "./hlc";
import type { Book, Position } from "./types";

export const ACCEPTED_EXTENSIONS = [".epub", ".mobi", ".azw3", ".azw", ".fb2", ".cbz", ".pdf"] as const;
export const ACCEPT_ATTR = ACCEPTED_EXTENSIONS.join(",");

export function isSupportedFile(file: File): boolean {
  const name = file.name.toLowerCase();
  return ACCEPTED_EXTENSIONS.some((ext) => name.endsWith(ext));
}

export async function sha256Hex(blob: Blob): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", await blob.arrayBuffer());
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
}

function filenameTitle(name: string): string {
  return name.replace(/\.[^.]+$/, "").replace(/[_]+/g, " ").trim() || name;
}

function formatFromName(name: string): BookFormat {
  const ext = name.toLowerCase().split(".").pop();
  if (ext === "azw") return "azw3";
  return (["epub", "mobi", "azw3", "fb2", "cbz", "pdf"] as const).find((f) => f === ext) ?? "epub";
}

export type ImportResult =
  | { status: "added" | "duplicate" | "restored"; book: Book }
  | { status: "unsupported"; name: string };

let persistRequested = false;
async function requestPersistence(): Promise<void> {
  if (persistRequested) return;
  persistRequested = true;
  try {
    await navigator.storage?.persist?.();
  } catch {
    // persistence is best-effort
  }
}

export async function importBook(file: File): Promise<ImportResult> {
  if (!isSupportedFile(file)) return { status: "unsupported", name: file.name };
  void requestPersistence();
  const sha256 = await sha256Hex(file);
  const existing = await db.books.where("sha256").equals(sha256).first();
  if (existing) {
    if (!existing.deletedAt) return { status: "duplicate", book: existing };
    const restored: Book = { ...existing, deletedAt: undefined, updatedAt: Date.now(), hlc: hlc.now(), dirty: 1 };
    await db.books.put(restored);
    return { status: "restored", book: restored };
  }
  let format: BookFormat;
  try {
    format = await detectFormat(file, file.name);
  } catch {
    format = formatFromName(file.name);
  }
  let meta: Partial<BookMeta> = {};
  try {
    meta = await readMetadata(file, file.name);
  } catch {
    meta = {};
  }
  const nowMs = Date.now();
  const book: Book = {
    id: bookIdFromSha256(sha256),
    sha256,
    title: meta.title?.trim() || filenameTitle(file.name),
    author: meta.author,
    language: meta.language,
    format: meta.format ?? format,
    size: file.size,
    cover: meta.cover,
    addedAt: nowMs,
    updatedAt: nowMs,
    hlc: hlc.now(),
    syncState: "local",
    dirty: 1,
  };
  await db.transaction("rw", db.books, db.files, async () => {
    if (!(await db.files.get(sha256))) await db.files.put({ sha256, blob: new Blob([file], { type: file.type }) });
    await db.books.add(book);
  });
  return { status: "added", book };
}

export async function softDeleteBook(id: string): Promise<void> {
  const nowMs = Date.now();
  await db.books.update(id, { deletedAt: nowMs, updatedAt: nowMs, hlc: hlc.now(), dirty: 1 });
}

export async function touchBookOpened(id: string): Promise<void> {
  await db.books.update(id, { lastOpenedAt: Date.now() });
}

export async function getBookFile(book: Book): Promise<Blob | undefined> {
  return (await db.files.get(book.sha256))?.blob;
}

export async function savePosition(
  bookId: string,
  p: { cfi: string; progress: number; snippet?: string; chapter?: string },
): Promise<void> {
  const deviceId = getDeviceId();
  const current = await db.positions.get([bookId, deviceId]);
  if (current && current.cfi === p.cfi) return;
  const row: Position = {
    bookId,
    deviceId,
    cfi: p.cfi,
    progress: p.progress,
    snippet: p.snippet ?? "",
    chapter: p.chapter ?? "",
    hlc: hlc.now(),
    updatedAt: Date.now(),
    dirty: 1,
  };
  await db.positions.put(row);
}

/** Latest position across devices, by hybrid logical clock. */
export async function getLatestPosition(bookId: string): Promise<Position | undefined> {
  const rows = await db.positions.where("bookId").equals(bookId).toArray();
  return rows.sort((a, b) => (a.hlc < b.hlc ? 1 : -1))[0];
}

export async function bookProgressMap(): Promise<Map<string, number>> {
  const rows = await db.positions.toArray();
  const best = new Map<string, Position>();
  for (const r of rows) {
    const cur = best.get(r.bookId);
    if (!cur || cur.hlc < r.hlc) best.set(r.bookId, r);
  }
  return new Map([...best].map(([id, p]) => [id, p.progress]));
}
