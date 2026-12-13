import { describe, expect, it } from "vitest";
import { biasForStep, entropyLevel, formatDuration, leanPosition, leanStep, readMinutes, timeAgo } from "./format";

describe("lean", () => {
  it("maps bias to a five-step scale", () => {
    expect([-1, -0.7, -0.4, 0, 0.3, 0.8, 1].map(leanStep)).toEqual([0, 0, 1, 2, 3, 4, 4]);
    expect(leanStep(null)).toBe(-1);
    expect(leanStep(undefined)).toBe(-1);
    expect(leanStep(Number.NaN)).toBe(-1);
  });
  it("round-trips step centers", () => {
    for (const step of [0, 1, 2, 3, 4] as const) expect(leanStep(biasForStep(step))).toBe(step);
    expect(biasForStep(-1)).toBeNull();
  });
  it("positions a bias on the scale", () => {
    expect(leanPosition(-1)).toBe(0);
    expect(leanPosition(0)).toBe(0.5);
    expect(leanPosition(3)).toBe(1);
  });
});

describe("timeAgo", () => {
  const now = Date.parse("2026-06-10T12:00:00Z");
  it("formats minutes, hours and days in pt-BR", () => {
    expect(timeAgo(now - 5 * 60_000, now, "pt-BR")).toMatch(/5.*min/);
    expect(timeAgo(now - 3 * 3_600_000, now, "pt-BR")).toMatch(/3.*h/);
    expect(timeAgo(now - 3 * 86_400_000, now, "pt-BR")).toMatch(/3.*d/);
  });
  it("says now for fresh items and handles English", () => {
    expect(timeAgo(now - 10_000, now, "en")).toBe("now");
    expect(timeAgo(now - 2 * 3_600_000, now, "en")).toMatch(/2.*h/);
  });
  it("falls back to a date after a week and tolerates junk", () => {
    expect(timeAgo(now - 20 * 86_400_000, now, "en")).toMatch(/May/);
    expect(timeAgo("nope", now, "en")).toBe("");
  });
});

describe("misc formatting", () => {
  it("formats durations", () => {
    expect(formatDuration(75)).toBe("1:15");
    expect(formatDuration(3725)).toBe("1:02:05");
    expect(formatDuration(-3)).toBe("0:00");
  });
  it("estimates reading minutes", () => {
    expect(readMinutes(null)).toBeNull();
    expect(readMinutes(50)).toBe(1);
    expect(readMinutes(1100)).toBe(5);
  });
  it("describes entropy in plain levels", () => {
    expect(entropyLevel(3.4, 12)).toBe("high");
    expect(entropyLevel(2, 12)).toBe("mid");
    expect(entropyLevel(0.5, 12)).toBe("low");
  });
});
