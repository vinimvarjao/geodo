import "fake-indexeddb/auto";
import type { GeodoEvent } from "@geodo/core";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { db } from "./db";
import { appendEvent } from "./events";
import { applyPauseResumes, loadGeodoSettings, loadGeodoState, PAUSE_RESUMES_KEY, WORRIED_HOUR_KEY } from "./geodo-state";
import { setSetting } from "./settings";

beforeEach(async () => {
  const store = new Map<string, string>();
  vi.stubGlobal("localStorage", {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => void store.set(k, v),
  });
  await db.settings.clear();
  await db.events.clear();
});

describe("loadGeodoSettings", () => {
  it("defaults to the device timezone only", async () => {
    expect(await loadGeodoSettings(db, "America/Sao_Paulo")).toEqual({ timezone: "America/Sao_Paulo" });
  });

  it("maps the synced worried hour", async () => {
    await setSetting(WORRIED_HOUR_KEY, 20);
    expect(await loadGeodoSettings(db, "UTC")).toEqual({ timezone: "UTC", worriedFromHour: 20 });
  });

  it("ignores invalid hours", async () => {
    await setSetting(WORRIED_HOUR_KEY, 31);
    expect(await loadGeodoSettings(db, "UTC")).toEqual({ timezone: "UTC" });
  });
});

describe("applyPauseResumes", () => {
  const pause = (at: number, from: string, to: string): GeodoEvent => ({ type: "pause", at, from, to });

  it("shortens a pause ended early", () => {
    const out = applyPauseResumes([pause(1, "2026-03-01", "2026-03-10")], [{ at: 5, day: "2026-03-04" }]);
    expect(out).toEqual([pause(1, "2026-03-01", "2026-03-03")]);
  });

  it("drops a pause resumed on its first day", () => {
    expect(applyPauseResumes([pause(1, "2026-03-04", "2026-03-10")], [{ at: 5, day: "2026-03-04" }])).toEqual([]);
  });

  it("keeps pauses created after the resume", () => {
    const later = pause(9, "2026-03-06", "2026-03-08");
    expect(applyPauseResumes([later], [{ at: 5, day: "2026-03-04" }])).toEqual([later]);
  });
});

describe("loadGeodoState", () => {
  it("applies the rest day and pause to the engine state", async () => {
    const now = Date.parse("2026-03-04T15:00:00Z"); // Wednesday
    await appendEvent({ type: "rest_day_set", at: Date.parse("2026-03-01T12:00:00Z"), weekday: 3 });
    const rest = await loadGeodoState(now, db);
    expect(rest.state.todayStatus).toBe("rest");

    await db.events.clear();
    await appendEvent({ type: "pause", at: now - 1000, from: "2026-03-04", to: "2026-03-06" });
    expect((await loadGeodoState(now, db)).state.todayStatus).toBe("paused");

    await setSetting(PAUSE_RESUMES_KEY, [{ at: now, day: "2026-03-04" }]);
    expect((await loadGeodoState(now + 1, db)).state.todayStatus).toBe("none");
  });
});
