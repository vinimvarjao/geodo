import { describe, expect, it } from "vitest";
import { accountValue, formatRelative, remindersValue, type Translate } from "./row-values";

const t: Translate = (key, o) => `${key}${o ? JSON.stringify(o) : ""}`;

describe("formatRelative", () => {
  const now = 1_700_000_000_000;
  it("formats minutes in English", () => {
    expect(formatRelative(now - 2 * 60_000, now, "en")).toBe("2 minutes ago");
  });
  it("formats minutes in Portuguese", () => {
    expect(formatRelative(now - 2 * 60_000, now, "pt-BR")).toBe("há 2 minutos");
  });
  it("uses hours and days for older times", () => {
    expect(formatRelative(now - 3 * 3600_000, now, "en")).toBe("3 hours ago");
    expect(formatRelative(now - 2 * 86400_000, now, "en")).toBe("2 days ago");
  });
  it("treats the last seconds as now", () => {
    expect(formatRelative(now - 5000, now, "en")).toBe("now");
  });
});

describe("accountValue", () => {
  const base = { signedIn: true, status: "idle" as const, lastSyncedAt: 1000 };
  it("reports local only when signed out", () => {
    expect(accountValue(t, { ...base, signedIn: false }, 2000, "en")).toBe("profile.localOnly");
  });
  it("prioritises live status over last sync", () => {
    expect(accountValue(t, { ...base, status: "offline" }, 2000, "en")).toBe("profile.rows.offline");
  });
  it("shows connected when never synced", () => {
    expect(accountValue(t, { ...base, lastSyncedAt: null }, 2000, "en")).toBe("profile.rows.syncedNever");
  });
  it("shows relative time when idle", () => {
    expect(accountValue(t, base, 61_000, "en")).toContain("profile.rows.synced");
  });
});

describe("remindersValue", () => {
  it("covers off, one and two reminders", () => {
    const p = { enabled: false, time: "19:00", secondEnabled: true, secondTime: "21:00" };
    expect(remindersValue(t, p)).toBe("profile.rows.remindersOff");
    expect(remindersValue(t, { ...p, enabled: true, secondEnabled: false })).toContain("19:00");
    expect(remindersValue(t, { ...p, enabled: true })).toContain("21:00");
  });
});
