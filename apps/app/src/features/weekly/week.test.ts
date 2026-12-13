import "fake-indexeddb/auto";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { addCardsFromCrystal } from "../../data/cards";
import { db } from "../../data/db";
import { loadGeodoEvents } from "../../data/events";
import { getSetting } from "../../data/settings";
import { hardestCards, hasWeeklyReview, weekBounds, weekMetrics } from "./week";
import { finishWeeklyReview } from "./weekly-data";

const tz = "UTC";
const wed = Date.parse("2026-03-11T12:00:00Z");
const day = 86_400_000;

beforeEach(async () => {
  const store = new Map<string, string>();
  vi.stubGlobal("localStorage", {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => void store.set(k, v),
  });
  await Promise.all([db.cards.clear(), db.events.clear(), db.reflections.clear(), db.settings.clear()]);
});

describe("weekBounds", () => {
  it("returns the Monday to Sunday ISO week", () => {
    expect(weekBounds(wed, tz)).toEqual({ key: "2026-W11", startDay: "2026-03-09", endDay: "2026-03-15" });
  });
  it("handles Sunday and year boundaries", () => {
    expect(weekBounds(Date.parse("2026-03-15T23:00:00Z"), tz).startDay).toBe("2026-03-09");
    expect(weekBounds(Date.parse("2027-01-01T10:00:00Z"), tz)).toMatchObject({ key: "2026-W53", startDay: "2026-12-28" });
    expect(weekBounds(Date.parse("2024-12-30T10:00:00Z"), tz).key).toBe("2025-W01");
  });
});

describe("finishWeeklyReview", () => {
  const input = { goalDays: 5, time: "20:00", sentences: ["Uma", " ", "Duas"], lang: "pt-BR" as const, titlePrefix: "Revisão semanal" };

  it("saves goals, a free reflection and one event, and blocks duplicates in the same week", async () => {
    expect(await finishWeeklyReview(input, tz, wed)).toEqual({ ok: true });
    expect(await getSetting("weekly.goalDays")).toBe(5);
    expect(await getSetting("weekly.time")).toBe("20:00");
    const [r] = await db.reflections.toArray();
    expect(r).toMatchObject({ prompt: "free", sourceType: "other", sourceTitle: "Revisão semanal 2026-W11", text: "Uma\nDuas" });
    expect(await finishWeeklyReview(input, tz, wed + day)).toEqual({ ok: false, reason: "duplicate" });
    expect((await loadGeodoEvents()).filter((e) => e.type === "weekly_review")).toHaveLength(1);
    expect(await finishWeeklyReview(input, tz, wed + 7 * day)).toEqual({ ok: true });
  });

  it("detects reviews only inside the same week", async () => {
    await finishWeeklyReview(input, tz, wed);
    const events = await loadGeodoEvents();
    expect(hasWeeklyReview(events, wed + 2 * day, tz)).toBe(true);
    expect(hasWeeklyReview(events, wed + 7 * day, tz)).toBe(false);
  });
});

describe("hardestCards", () => {
  it("picks due cards with the most lapses, then lowest stability", async () => {
    await addCardsFromCrystal("r", [1, 2, 3, 4].map((n) => ({ front: `Q${n}`, back: "A" })), wed - day);
    const rows = await db.cards.toArray();
    const by = (f: string) => rows.find((r) => r.front === f)!;
    await db.cards.update(by("Q1").id, { fsrs: { ...by("Q1").fsrs, lapses: 3 } });
    await db.cards.update(by("Q2").id, { fsrs: { ...by("Q2").fsrs, lapses: 1, stability: 9 } });
    await db.cards.update(by("Q3").id, { fsrs: { ...by("Q3").fsrs, lapses: 1, stability: 2 } });
    await db.cards.update(by("Q4").id, { due: wed + day });
    const picked = hardestCards(await db.cards.toArray(), 3, wed).map((r) => r.front);
    expect(picked).toEqual(["Q1", "Q3", "Q2"]);
  });
});

describe("weekMetrics", () => {
  it("counts active days, words and reviews in the week only", () => {
    const m = weekMetrics(
      [
        { type: "crystallization", at: wed, wordCount: 40, sourceId: "a" },
        { type: "review", at: wed + 60_000, cardId: "c", rating: 3 },
        { type: "reading_session", at: wed + day, minutes: 10, sourceType: "book", sourceId: "b" },
        { type: "crystallization", at: wed - 10 * day, wordCount: 99, sourceId: "a" },
      ],
      wed,
      tz,
    );
    expect(m).toEqual({ daysActive: 2, wordsWritten: 40, cardsReviewed: 1 });
  });
});
