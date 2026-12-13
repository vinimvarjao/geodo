import type { Table } from "dexie";
import type { Annotation, Book, EventRow, Position } from "./types";

export const BOOK_ID_NAMESPACE = "6f1c2a4e-9b7d-4c3e-8a5f-2d0b1e7c9a34";

function sha1(data: Uint8Array): Uint8Array {
  const rotl = (x: number, n: number) => (x << n) | (x >>> (32 - n));
  const padded = new Uint8Array(((data.length + 9 + 63) >> 6) << 6);
  padded.set(data);
  padded[data.length] = 0x80;
  const view = new DataView(padded.buffer);
  view.setUint32(padded.length - 4, (data.length * 8) >>> 0);
  view.setUint32(padded.length - 8, Math.floor((data.length * 8) / 2 ** 32));
  let h0 = 0x67452301, h1 = 0xefcdab89 | 0, h2 = 0x98badcfe | 0, h3 = 0x10325476, h4 = 0xc3d2e1f0 | 0;
  const w = new Array<number>(80);
  for (let off = 0; off < padded.length; off += 64) {
    for (let i = 0; i < 16; i++) w[i] = view.getUint32(off + i * 4);
    for (let i = 16; i < 80; i++) w[i] = rotl((w[i - 3] as number) ^ (w[i - 8] as number) ^ (w[i - 14] as number) ^ (w[i - 16] as number), 1);
    let a = h0, b = h1, c = h2, d = h3, e = h4;
    for (let i = 0; i < 80; i++) {
      const [f, k] =
        i < 20 ? [(b & c) | (~b & d), 0x5a827999] : i < 40 ? [b ^ c ^ d, 0x6ed9eba1] : i < 60 ? [(b & c) | (b & d) | (c & d), 0x8f1bbcdc] : [b ^ c ^ d, 0xca62c1d6];
      const tmp = (rotl(a, 5) + (f as number) + e + (k as number) + (w[i] as number)) | 0;
      e = d; d = c; c = rotl(b, 30); b = a; a = tmp;
    }
    h0 = (h0 + a) | 0; h1 = (h1 + b) | 0; h2 = (h2 + c) | 0; h3 = (h3 + d) | 0; h4 = (h4 + e) | 0;
  }
  const out = new Uint8Array(20);
  const ov = new DataView(out.buffer);
  [h0, h1, h2, h3, h4].forEach((h, i) => ov.setUint32(i * 4, h >>> 0));
  return out;
}

/** UUID v5 (RFC 9562) of the lowercase hex sha256, so the same file gets the same id on every device. */
export function bookIdFromSha256(sha256: string): string {
  const ns = BOOK_ID_NAMESPACE.replace(/-/g, "");
  const nsBytes = Uint8Array.from(ns.match(/../g) ?? [], (h) => parseInt(h, 16));
  const name = new TextEncoder().encode(sha256.toLowerCase());
  const input = new Uint8Array(nsBytes.length + name.length);
  input.set(nsBytes);
  input.set(name, nsBytes.length);
  const hash = sha1(input).slice(0, 16);
  hash[6] = ((hash[6] as number) & 0x0f) | 0x50;
  hash[8] = ((hash[8] as number) & 0x3f) | 0x80;
  const hex = Array.from(hash, (b) => b.toString(16).padStart(2, "0")).join("");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

export interface RekeyTables {
  books: Table<Book, string>;
  positions: Table<Position, [string, string]>;
  annotations: Table<Annotation, string>;
  events: Table<EventRow, string>;
}

/** Re-keys books to their derived id and rewrites references; everything touched is marked dirty. */
export async function rekeyBooks(t: RekeyTables): Promise<void> {
  const map = new Map<string, string>();
  for (const book of await t.books.toArray()) {
    const id = bookIdFromSha256(book.sha256);
    if (id === book.id) continue;
    map.set(book.id, id);
    await t.books.delete(book.id);
    await t.books.put({ ...book, id, dirty: 1 });
  }
  if (map.size === 0) return;
  for (const p of await t.positions.toArray()) {
    const id = map.get(p.bookId);
    if (!id) continue;
    await t.positions.delete([p.bookId, p.deviceId]);
    await t.positions.put({ ...p, bookId: id, dirty: 1 });
  }
  await t.annotations.toCollection().modify((a) => {
    const id = map.get(a.bookId);
    if (id) {
      a.bookId = id;
      a.dirty = 1;
    }
  });
  await t.events.toCollection().modify((e) => {
    const id = typeof e.payload.sourceId === "string" ? map.get(e.payload.sourceId) : undefined;
    if (id) {
      e.payload = { ...e.payload, sourceId: id };
      e.dirty = 1;
    }
  });
}
