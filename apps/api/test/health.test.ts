import { describe, expect, it } from "vitest";
import { createTestApp } from "./helpers.js";

describe("GET /health", () => {
  it("returns 200 without auth", async () => {
    const { app } = await createTestApp();
    const res = await app.request("/health");
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ status: "ok", db: "up" });
  });

  it("answers 401 on placeholder routers without a token", async () => {
    const { app } = await createTestApp();
    for (const path of ["/sync", "/mcp"]) expect((await app.request(path)).status).toBe(401);
  });

  it("returns 503 when the database fails", async () => {
    const { app } = await createTestApp({ checkDb: async () => Promise.reject(new Error("down")) });
    const res = await app.request("/health");
    expect(res.status).toBe(503);
    expect(await res.json()).toEqual({ status: "error", db: "down" });
  });
});
