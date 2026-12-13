import { describe, expect, it } from "vitest";
import { computeBadges, type GeodoEvent } from "./index.js";
import { addDays } from "./time.js";

const ms = (day: string, hm = "12:00") => Date.parse(`${day}T${hm}:00Z`);
const D0 = "2026-03-02";
const crystal = (day: string, extra: Partial<Extract<GeodoEvent, { type: "crystallization" }>> = {}): GeodoEvent => ({
  type: "crystallization", at: ms(day, "12:05"), wordCount: 50, sourceId: "s", ...extra,
});
const fullDay = (day: string): GeodoEvent[] => [
  { type: "reading_session", at: ms(day, "09:00"), minutes: 10, sourceType: "book", sourceId: "b" },
  crystal(day),
];
const get = (bs: ReturnType<typeof computeBadges>, id: string, tier?: number) =>
  bs.find((b) => b.id === id && b.tier === tier)!;

describe("badges", () => {
  it("starts all locked with zero progress", () => {
    const bs = computeBadges([], ms(D0));
    expect(bs).toHaveLength(7);
    expect(bs.every((b) => b.earnedAt === null && b.progress === 0)).toBe(true);
  });

  it("first crystal records the time of the first crystallization", () => {
    const evs = [crystal(D0)];
    expect(get(computeBadges(evs, ms(D0, "13:00")), "first_crystal")).toMatchObject({ earnedAt: ms(D0, "12:05"), progress: 1, target: 1 });
  });

  it("explainer and voice use the 10th qualifying event", () => {
    const evs = Array.from({ length: 12 }, (_, i) => crystal(addDays(D0, i), { feynman: true, audioSeconds: 20 }));
    const bs = computeBadges(evs, ms(addDays(D0, 20)));
    expect(get(bs, "explainer").earnedAt).toBe(evs[9]!.at);
    expect(get(bs, "voice").earnedAt).toBe(evs[9]!.at);
    const partial = computeBadges(evs.slice(0, 4), ms(addDays(D0, 20)));
    expect(get(partial, "explainer")).toMatchObject({ earnedAt: null, progress: 4, target: 10 });
  });

  it("reviewer needs 100 reviews", () => {
    const evs: GeodoEvent[] = Array.from({ length: 100 }, (_, i) => ({ type: "review", at: ms(D0) + i, cardId: `c${i}`, rating: 3 }));
    expect(get(computeBadges(evs.slice(0, 99), ms(D0, "23:00")), "reviewer").earnedAt).toBeNull();
    expect(get(computeBadges(evs, ms(D0, "23:00")), "reviewer").earnedAt).toBe(evs[99]!.at);
  });

  it("consistency tiers follow the longest streak and keep earned date after a break", () => {
    const evs = Array.from({ length: 7 }, (_, i) => fullDay(addDays(D0, i))).flat();
    const now = ms(addDays(D0, 40));
    const bs = computeBadges(evs, now);
    expect(get(bs, "consistency", 1)).toMatchObject({ earnedAt: ms(addDays(D0, 6), "12:05"), progress: 7, target: 7 });
    expect(get(bs, "consistency", 2)).toMatchObject({ earnedAt: null, progress: 7, target: 30 });
    expect(get(bs, "consistency", 3).earnedAt).toBeNull();
  });

  it("ignores events after now", () => {
    expect(get(computeBadges([crystal(D0)], ms(D0, "08:00")), "first_crystal").earnedAt).toBeNull();
  });
});
