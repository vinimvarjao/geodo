import { describe, expect, it, vi } from "vitest";
import { createApp } from "../src/app.js";

const env = { corsOrigin: "http://localhost:5173" };

describe("GET /health", () => {
  it("returns 200 when the database responds", async () => {
    const checkDb = vi.fn().mockResolvedValue(undefined);
    const res = await createApp({ env, checkDb }).request("/health");
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ status: "ok", db: "up" });
    expect(checkDb).toHaveBeenCalledOnce();
  });

  it("returns 503 when the database fails", async () => {
    const checkDb = vi.fn().mockRejectedValue(new Error("down"));
    const res = await createApp({ env, checkDb }).request("/health");
    expect(res.status).toBe(503);
    expect(await res.json()).toEqual({ status: "error", db: "down" });
  });

  it("answers 501 on placeholder routers", async () => {
    const app = createApp({ env, checkDb: async () => {} });
    for (const path of ["/sync", "/files", "/mcp"]) {
      expect((await app.request(path)).status).toBe(501);
    }
  });
});
