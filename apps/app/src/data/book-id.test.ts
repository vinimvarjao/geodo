import "fake-indexeddb/auto";
import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { BOOK_ID_NAMESPACE, bookIdFromSha256, rekeyBooks } from "./book-id";
import { GeodoDb } from "./db";

describe("bookIdFromSha256", () => {
  it("matches a reference SHA-1 based uuid v5 for the project namespace", () => {
    for (const sha of ["ab".repeat(32), "00".repeat(32), "0123456789abcdef".repeat(4)]) {
      const h = createHash("sha1").update(Buffer.concat([Buffer.from(BOOK_ID_NAMESPACE.replace(/-/g, ""), "hex"), Buffer.from(sha)])).digest();
      h[6] = (h[6]! & 0x0f) | 0x50;
      h[8] = (h[8]! & 0x3f) | 0x80;
      const x = h.subarray(0, 16).toString("hex");
      expect(bookIdFromSha256(sha)).toBe(`${x.slice(0, 8)}-${x.slice(8, 12)}-${x.slice(12, 16)}-${x.slice(16, 20)}-${x.slice(20)}`);
    }
  });
  it("is deterministic, versioned and case-insensitive", () => {
    const sha = "ab".repeat(32);
    const id = bookIdFromSha256(sha);
    expect(id).toBe(bookIdFromSha256(sha.toUpperCase()));
    expect(id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-5[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
    expect(id).not.toBe(bookIdFromSha256("cd".repeat(32)));
  });
});

describe("rekeyBooks", () => {
  it("re-keys books and rewrites references, marking them dirty", async () => {
    const db = new GeodoDb("rekey");
    await db.open();
    const sha = "ab".repeat(32);
    const newId = bookIdFromSha256(sha);
    await db.books.put({ id: "old", sha256: sha, title: "T", format: "epub", size: 1, addedAt: 1, updatedAt: 1, hlc: "h", syncState: "local", dirty: 0 });
    await db.positions.put({ bookId: "old", deviceId: "d", cfi: "c", progress: 0.1, snippet: "", chapter: "", hlc: "h", updatedAt: 1, dirty: 0 });
    await db.annotations.put({ id: "a", bookId: "old", kind: "highlight", cfiRange: "r", color: "teal", text: "t", hlc: "h", createdAt: 1, updatedAt: 1, dirty: 0 });
    await db.events.put({ id: "e", type: "reading_session", payload: { sourceId: "old" }, at: 1, deviceId: "d", dirty: 0 });
    await db.transaction("rw", [db.books, db.positions, db.annotations, db.events], () => rekeyBooks(db as never));
    expect(await db.books.get("old")).toBeUndefined();
    expect((await db.books.get(newId))?.dirty).toBe(1);
    expect((await db.positions.get([newId, "d"]))?.dirty).toBe(1);
    expect(await db.positions.get(["old", "d"])).toBeUndefined();
    expect((await db.annotations.get("a"))?.bookId).toBe(newId);
    expect((await db.events.get("e"))?.payload.sourceId).toBe(newId);
  });
});
