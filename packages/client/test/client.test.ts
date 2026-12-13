import { describe, expect, it } from "vitest";
import { CHUNK_SIZE, createClient, sha256OfBlob } from "../src/index.js";

function fakeServer() {
  const calls: { method: string; url: string; range?: string | null }[] = [];
  let stored = 0;
  let failFirstPatch = true;
  const f: typeof fetch = async (input, init) => {
    const url = String(input);
    const method = init?.method ?? "GET";
    const headers = new Headers(init?.headers);
    calls.push({ method, url, range: headers.get("content-range") });
    const j = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
    if (url.endsWith("/upload-status")) return j({ complete: false, offset: stored });
    if (method === "PATCH") {
      const m = /bytes (\d+)-(\d+)\/(\d+)/.exec(headers.get("content-range")!)!;
      if (failFirstPatch) {
        failFirstPatch = false;
        stored = 0;
        return j({ error: "offset_mismatch", offset: 0 }, 409);
      }
      stored = Number(m[2]) + 1;
      return j({ complete: stored === Number(m[3]), offset: stored }, stored === Number(m[3]) ? 201 : 202);
    }
    if (url.endsWith("/books")) return j({ error: "unauthorized" }, 401);
    return j({});
  };
  return { f, calls };
}

describe("client", () => {
  it("uploads in 5 MB chunks, recovers from offset mismatch, reports progress", async () => {
    const { f, calls } = fakeServer();
    const client = createClient({ baseUrl: "http://x/", tokenStore: { get: () => "t", set: () => {} }, fetch: f });
    const blob = new Blob([new Uint8Array(CHUNK_SIZE + 10)]);
    const progress: number[] = [];
    const res = await client.files.upload(blob, await sha256OfBlob(blob), (s) => progress.push(s));
    expect(res.ok).toBe(true);
    const ranges = calls.filter((c) => c.method === "PATCH").map((c) => c.range);
    expect(ranges.at(-1)).toBe(`bytes ${CHUNK_SIZE}-${CHUNK_SIZE + 9}/${CHUNK_SIZE + 10}`);
    expect(progress.at(-1)).toBe(CHUNK_SIZE + 10);
  });

  it("returns typed errors instead of throwing", async () => {
    const { f } = fakeServer();
    const client = createClient({ baseUrl: "http://x", tokenStore: { get: () => null, set: () => {} }, fetch: f });
    const r = await client.books.list();
    expect(r).toMatchObject({ ok: false, error: { kind: "http", status: 401, code: "unauthorized" } });
    const net = createClient({
      baseUrl: "http://x",
      tokenStore: { get: () => null, set: () => {} },
      fetch: () => Promise.reject(new TypeError("offline")),
    });
    expect(await net.books.list()).toMatchObject({ ok: false, error: { kind: "network" } });
  });
});
