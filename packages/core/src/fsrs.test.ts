import { describe, expect, it } from "vitest";
import { crystalShine, newCard, retrievability, reviewCard } from "./index.js";

const t0 = Date.parse("2026-03-02T12:00:00Z");
const day = 86_400_000;

describe("fsrs wrapper", () => {
  it("creates a new card with zero reps", () => {
    const c = newCard(t0);
    expect(c.reps).toBe(0);
    expect(retrievability(c, t0)).toBe(0);
  });

  it("reviewing increments reps and schedules in the future", () => {
    const c = reviewCard(newCard(t0), 3, t0);
    expect(c.reps).toBe(1);
    expect(c.due.getTime()).toBeGreaterThan(t0);
  });

  it("retrievability decays over time", () => {
    const c = reviewCard(newCard(t0), 3, t0);
    const soon = retrievability(c, t0 + day);
    const later = retrievability(c, t0 + 60 * day);
    expect(soon).toBeGreaterThan(later);
    expect(soon).toBeLessThanOrEqual(1);
    expect(later).toBeGreaterThan(0);
  });

  it("crystalShine is the mean retrievability", () => {
    const a = reviewCard(newCard(t0), 4, t0);
    const b = reviewCard(newCard(t0), 1, t0);
    const now = t0 + 10 * day;
    const expected = (retrievability(a, now) + retrievability(b, now)) / 2;
    expect(crystalShine([a, b], now)).toBeCloseTo(expected, 10);
    expect(crystalShine([], now)).toBe(0);
  });

  it("shine dulls as knowledge fades", () => {
    const c = reviewCard(newCard(t0), 3, t0);
    expect(crystalShine([c], t0 + 1 * day)).toBeGreaterThan(crystalShine([c], t0 + 90 * day));
  });
});
