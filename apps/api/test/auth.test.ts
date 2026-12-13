import { describe, expect, it } from "vitest";
import { createTestApp } from "./helpers.js";

describe("auth", () => {
  it("allows setup once, then closes registration", async () => {
    const { app, json } = await createTestApp();
    expect(await (await app.request("/auth/status")).json()).toEqual({ setupRequired: true });
    const ok = await app.request("/auth/setup", json({ email: "a@b.co", password: "long enough pw" }));
    expect(ok.status).toBe(201);
    const again = await app.request("/auth/setup", json({ email: "c@d.co", password: "long enough pw" }));
    expect(again.status).toBe(403);
    expect(await (await app.request("/auth/status")).json()).toEqual({ setupRequired: false });
  });

  it("rejects weak passwords at setup", async () => {
    const { app, json } = await createTestApp();
    expect((await app.request("/auth/setup", json({ email: "a@b.co", password: "short" }))).status).toBe(400);
  });

  it("logs in, resolves /me, and logs out", async () => {
    const { app, json, setup } = await createTestApp();
    await setup();
    const res = await app.request(
      "/auth/login",
      json({ email: "me@example.com", password: "correct horse battery", deviceName: "Pixel", platform: "android" }),
    );
    expect(res.status).toBe(200);
    const { token } = (await res.json()) as { token: string };
    const auth = { authorization: `Bearer ${token}` };
    const me = await app.request("/auth/me", { headers: auth });
    expect(me.status).toBe(200);
    const body = (await me.json()) as { user: { email: string }; device: { name: string; platform: string } };
    expect(body.user.email).toBe("me@example.com");
    expect(body.device).toMatchObject({ name: "Pixel", platform: "android" });
    expect((await app.request("/auth/logout", { method: "POST", headers: auth })).status).toBe(204);
    expect((await app.request("/auth/me", { headers: auth })).status).toBe(401);
  });

  it("rejects bad passwords and unknown users identically", async () => {
    const { app, json, setup } = await createTestApp();
    await setup();
    const bad = await app.request("/auth/login", json({ email: "me@example.com", password: "nope nope nope" }));
    const unknown = await app.request("/auth/login", json({ email: "x@example.com", password: "nope nope nope" }));
    expect(bad.status).toBe(401);
    expect(unknown.status).toBe(401);
    expect(await bad.json()).toEqual(await unknown.json());
  });

  it("requires a bearer token on protected routes but not /health", async () => {
    const { app } = await createTestApp();
    expect((await app.request("/health")).status).toBe(200);
    expect((await app.request("/books")).status).toBe(401);
    expect((await app.request("/books", { headers: { authorization: "Bearer abcdefghijklmnopqrstuvwxyz" } })).status).toBe(401);
  });

  it("rate limits login to 5 per minute", async () => {
    const { app, json, setup } = await createTestApp();
    await setup();
    const statuses: number[] = [];
    for (let i = 0; i < 6; i++) {
      statuses.push((await app.request("/auth/login", json({ email: "me@example.com", password: "wrong wrong wrong" }))).status);
    }
    expect(statuses).toEqual([401, 401, 401, 401, 401, 429]);
  });

  it("answers CORS preflight for capacitor origins", async () => {
    const { app } = await createTestApp();
    const res = await app.request("/books", {
      method: "OPTIONS",
      headers: { origin: "capacitor://localhost", "access-control-request-method": "PUT" },
    });
    expect(res.headers.get("access-control-allow-origin")).toBe("capacitor://localhost");
  });
});
