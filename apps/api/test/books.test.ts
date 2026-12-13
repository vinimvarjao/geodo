import { beforeAll, describe, expect, it } from "vitest";
import { createTestApp, sha } from "./helpers.js";

let ctx: Awaited<ReturnType<typeof createTestApp>>;
let h: Record<string, string>;
beforeAll(async () => {
  ctx = await createTestApp();
  h = { authorization: `Bearer ${await ctx.setup()}`, "content-type": "application/json" };
});

const id = "11111111-1111-4111-8111-111111111111";
const meta = (hlc: string, title = "T") => ({ title, format: "epub", size: 10, sha256: sha("book"), hlc });
const put = (hlc: string, title?: string) =>
  ctx.app.request(`/books/${id}`, { method: "PUT", headers: h, body: JSON.stringify(meta(hlc, title)) });

describe("books", () => {
  it("upserts last-writer-wins by hlc and soft deletes", async () => {
    expect(((await (await put("0002", "new")).json()) as { applied: boolean }).applied).toBe(true);
    const stale = (await (await put("0001", "old")).json()) as { applied: boolean; book: { title: string } };
    expect(stale).toMatchObject({ applied: false, book: { title: "new" } });
    const del = await ctx.app.request(`/books/${id}?hlc=0003`, { method: "DELETE", headers: h });
    expect(((await del.json()) as { book: { deletedAt: string } }).book.deletedAt).toBeTruthy();
    const list = (await (await ctx.app.request("/books", { headers: h })).json()) as { books: unknown[] };
    expect(list.books).toHaveLength(0);
    const all = (await (await ctx.app.request("/books?include_deleted=true", { headers: h })).json()) as { books: unknown[] };
    expect(all.books).toHaveLength(1);
    expect(((await (await put("0002")).json()) as { applied: boolean }).applied).toBe(false);
    expect(((await (await put("0004")).json()) as { book: { deletedAt: unknown } }).book.deletedAt).toBeNull();
  });

  it("filters by updated_since and rejects a duplicate sha with another id", async () => {
    const future = new Date(Date.now() + 60_000).toISOString();
    const list = (await (await ctx.app.request(`/books?updated_since=${future}`, { headers: h })).json()) as { books: unknown[] };
    expect(list.books).toHaveLength(0);
    const dup = await ctx.app.request("/books/22222222-2222-4222-8222-222222222222", {
      method: "PUT",
      headers: h,
      body: JSON.stringify(meta("0009")),
    });
    expect(dup.status).toBe(409);
  });

  it("stores and serves covers, rejecting non-images", async () => {
    const png = Buffer.concat([Buffer.from([0x89]), Buffer.from("PNG\r\n\x1a\n"), Buffer.alloc(50, 1)]);
    const up = await ctx.app.request(`/books/${id}/cover`, { method: "PUT", headers: { authorization: h.authorization! }, body: png });
    expect(up.status).toBe(200);
    const get = await ctx.app.request(`/books/${id}/cover`, { headers: h });
    expect(get.headers.get("content-type")).toBe("image/png");
    expect(Buffer.from(await get.arrayBuffer()).equals(png)).toBe(true);
    const bad = await ctx.app.request(`/books/${id}/cover`, { method: "PUT", headers: { authorization: h.authorization! }, body: "hello" });
    expect(bad.status).toBe(415);
    const big = await ctx.app.request(`/books/${id}/cover`, {
      method: "PUT",
      headers: { authorization: h.authorization! },
      body: Buffer.concat([png, Buffer.alloc(2 * 1024 * 1024)]),
    });
    expect(big.status).toBe(413);
  });
});
