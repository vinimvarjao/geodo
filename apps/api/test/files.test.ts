import { randomBytes } from "node:crypto";
import { beforeAll, describe, expect, it } from "vitest";
import { createTestApp, sha } from "./helpers.js";

let ctx: Awaited<ReturnType<typeof createTestApp>>;
let h: Record<string, string>;
beforeAll(async () => {
  ctx = await createTestApp({ maxFileBytes: 1024 * 1024 });
  h = { authorization: `Bearer ${await ctx.setup()}` };
});

const pdf = (n: number) => Buffer.concat([Buffer.from("%PDF-1.7\n"), randomBytes(n)]);

describe("files", () => {
  it("uploads whole, is idempotent, and serves with headers", async () => {
    const data = pdf(5000);
    const s = sha(data);
    expect((await ctx.app.request(`/files/${s}`, { method: "HEAD", headers: h })).status).toBe(404);
    const put = await ctx.app.request(`/files/${s}`, { method: "PUT", headers: h, body: data });
    expect(put.status).toBe(201);
    const again = await ctx.app.request(`/files/${s}`, { method: "PUT", headers: h, body: data });
    expect(await again.json()).toMatchObject({ created: false });
    const head = await ctx.app.request(`/files/${s}`, { method: "HEAD", headers: h });
    expect(head.headers.get("content-length")).toBe(String(data.length));
    const get = await ctx.app.request(`/files/${s}`, { headers: h });
    expect(get.headers.get("content-type")).toBe("application/pdf");
    expect(get.headers.get("etag")).toBe(`"${s}"`);
    expect(get.headers.get("cache-control")).toContain("immutable");
    expect(Buffer.from(await get.arrayBuffer()).equals(data)).toBe(true);
  });

  it("rejects hash mismatch with 422 and stores nothing", async () => {
    const data = pdf(100);
    const wrong = sha("other");
    const res = await ctx.app.request(`/files/${wrong}`, { method: "PUT", headers: h, body: data });
    expect(res.status).toBe(422);
    expect((await ctx.app.request(`/files/${wrong}`, { method: "HEAD", headers: h })).status).toBe(404);
  });

  it("rejects invalid sha256 and oversized uploads", async () => {
    expect((await ctx.app.request("/files/..%2F..%2Fetc", { method: "PUT", headers: h, body: "x" })).status).toBe(400);
    expect((await ctx.app.request(`/files/${"A".repeat(64)}`, { headers: h })).status).toBe(400);
    const big = pdf(1024 * 1024 + 10);
    expect((await ctx.app.request(`/files/${sha(big)}`, { method: "PUT", headers: h, body: big })).status).toBe(413);
  });

  it("supports resumable chunked upload", async () => {
    const data = pdf(3000);
    const s = sha(data);
    const total = data.length;
    const patch = (start: number, end: number) =>
      ctx.app.request(`/files/${s}`, {
        method: "PATCH",
        headers: { ...h, "content-range": `bytes ${start}-${end - 1}/${total}` },
        body: data.subarray(start, end),
      });
    expect(await (await ctx.app.request(`/files/${s}/upload-status`, { headers: h })).json()).toEqual({ complete: false, offset: 0 });
    expect((await patch(0, 1000)).status).toBe(202);
    const status = await ctx.app.request(`/files/${s}/upload-status`, { headers: h });
    expect(await status.json()).toEqual({ complete: false, offset: 1000 });
    const gap = await patch(2000, 3000);
    expect(gap.status).toBe(409);
    expect(await gap.json()).toMatchObject({ offset: 1000 });
    expect((await patch(1000, 2000)).status).toBe(202);
    const done = await patch(2000, total);
    expect(done.status).toBe(201);
    expect(await (await ctx.app.request(`/files/${s}/upload-status`, { headers: h })).json()).toMatchObject({ complete: true, offset: total });
    const get = await ctx.app.request(`/files/${s}`, { headers: h });
    expect(Buffer.from(await get.arrayBuffer()).equals(data)).toBe(true);
  });

  it("rejects a chunked upload whose final hash mismatches", async () => {
    const data = pdf(500);
    const s = sha("not it");
    const res = await ctx.app.request(`/files/${s}`, {
      method: "PATCH",
      headers: { ...h, "content-range": `bytes 0-${data.length - 1}/${data.length}` },
      body: data,
    });
    expect(res.status).toBe(422);
    expect(await (await ctx.app.request(`/files/${s}/upload-status`, { headers: h })).json()).toEqual({ complete: false, offset: 0 });
  });

  it("serves byte ranges with 206 and 416", async () => {
    const data = pdf(2000);
    const s = sha(data);
    await ctx.app.request(`/files/${s}`, { method: "PUT", headers: h, body: data });
    const r = await ctx.app.request(`/files/${s}`, { headers: { ...h, range: "bytes=10-19" } });
    expect(r.status).toBe(206);
    expect(r.headers.get("content-range")).toBe(`bytes 10-19/${data.length}`);
    expect(Buffer.from(await r.arrayBuffer()).equals(data.subarray(10, 20))).toBe(true);
    const suffix = await ctx.app.request(`/files/${s}`, { headers: { ...h, range: "bytes=-5" } });
    expect(Buffer.from(await suffix.arrayBuffer()).equals(data.subarray(data.length - 5))).toBe(true);
    const bad = await ctx.app.request(`/files/${s}`, { headers: { ...h, range: `bytes=${data.length + 5}-` } });
    expect(bad.status).toBe(416);
    const cached = await ctx.app.request(`/files/${s}`, { headers: { ...h, "if-none-match": `"${s}"` } });
    expect(cached.status).toBe(304);
  });
});
