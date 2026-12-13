import "fake-indexeddb/auto";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { addCardsFromCrystal, countDueCards, currentShine, describeInterval, dueCards, previewIntervals, rateCard } from "./cards";
import { db } from "./db";
import { loadGeodoEvents } from "./events";
import { deserializeFsrs, serializeFsrs } from "./fsrs-codec";
import { cardFromSync, cardToSync } from "./sync-mapping";
import { newCard, reviewCard } from "@geodo/core";

const t0 = Date.parse("2026-03-02T12:00:00Z");
const day = 86_400_000;

beforeEach(async () => {
  const store = new Map<string, string>();
  vi.stubGlobal("localStorage", {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => void store.set(k, v),
  });
  await db.cards.clear();
  await db.events.clear();
});

const flashcards = [
  { front: "Q1", back: "A1" },
  { front: "Q2", back: "A2" },
];

describe("addCardsFromCrystal", () => {
  it("creates one dirty new card per flashcard, due now", async () => {
    await addCardsFromCrystal("r1", flashcards, t0);
    const rows = await db.cards.toArray();
    expect(rows).toHaveLength(2);
    expect(rows.map((r) => r.front).sort()).toEqual(["Q1", "Q2"]);
    for (const r of rows) {
      expect(r.reflectionId).toBe("r1");
      expect(r.dirty).toBe(1);
      expect(r.due).toBe(t0);
      expect(r.hlc).toBeTruthy();
      expect(r.fsrs.reps).toBe(0);
    }
    expect(new Set(rows.map((r) => r.id)).size).toBe(2);
  });

  it("does nothing for an empty list", async () => {
    await addCardsFromCrystal("r1", []);
    expect(await db.cards.count()).toBe(0);
  });
});

describe("due query", () => {
  it("returns only due, non-deleted cards oldest first", async () => {
    await addCardsFromCrystal("r1", flashcards, t0);
    const [a, b] = await db.cards.orderBy("id").toArray();
    await db.cards.update(a!.id, { due: t0 + day });
    expect((await dueCards(t0)).map((c) => c.id)).toEqual([b!.id]);
    expect(await countDueCards(t0 + day)).toBe(2);
    await db.cards.update(b!.id, { deletedAt: t0 });
    expect((await dueCards(t0 + day)).map((c) => c.id)).toEqual([a!.id]);
  });
});

describe("rateCard", () => {
  it("reschedules the card and appends a review event", async () => {
    await addCardsFromCrystal("r1", flashcards, t0);
    const [row] = await dueCards(t0);
    const updated = await rateCard(row!.id, 3, t0);
    expect(updated!.due).toBeGreaterThan(t0);
    expect(updated!.fsrs.reps).toBe(1);
    expect(updated!.dirty).toBe(1);
    expect(updated!.hlc > row!.hlc).toBe(true);
    expect(await countDueCards(t0)).toBe(1);
    const events = await loadGeodoEvents();
    expect(events).toEqual([{ type: "review", at: t0, cardId: row!.id, rating: 3 }]);
  });

  it("ignores unknown cards", async () => {
    expect(await rateCard("missing", 3, t0)).toBeUndefined();
    expect(await loadGeodoEvents()).toEqual([]);
  });

  it("previews increasing intervals from Again to Easy", async () => {
    await addCardsFromCrystal("r1", [{ front: "Q", back: "A" }], t0);
    const [row] = await dueCards(t0);
    const p = previewIntervals(row!, t0);
    expect(p[1]).toBeLessThanOrEqual(p[3]);
    expect(p[3]).toBeLessThan(p[4]);
  });

  it("raises the crystal shine after a review", async () => {
    await addCardsFromCrystal("r1", [{ front: "Q", back: "A" }], t0);
    expect(await currentShine(t0)).toBe(0);
    await rateCard((await dueCards(t0))[0]!.id, 4, t0);
    expect(await currentShine(t0 + 1000)).toBeGreaterThan(0.9);
  });
});

describe("serialization", () => {
  it("round-trips a reviewed card through JSON", () => {
    const card = reviewCard(newCard(t0), 3, t0);
    const json = JSON.parse(JSON.stringify(serializeFsrs(card))) as Record<string, unknown>;
    expect(typeof json.due).toBe("string");
    const back = deserializeFsrs(json, t0);
    expect(back.due.getTime()).toBe(card.due.getTime());
    expect(back.last_review?.getTime()).toBe(card.last_review?.getTime());
    expect(back.stability).toBe(card.stability);
    expect(back.reps).toBe(1);
  });

  it("falls back to a new card for malformed data", () => {
    const back = deserializeFsrs({ due: "garbage", stability: "x", reps: 4 }, t0);
    expect(Number.isNaN(back.due.getTime())).toBe(false);
    expect(back.reps).toBe(4);
    expect(back.stability).toBe(0);
  });

  it("round-trips through the sync mapping", async () => {
    await addCardsFromCrystal("r1", [{ front: "Q", back: "A" }], t0);
    const [row] = await dueCards(t0);
    const back = cardFromSync(cardToSync(row!));
    expect(back).toEqual({ ...row, dirty: 0 });
  });
});

describe("describeInterval", () => {
  it("picks a readable unit", () => {
    expect(describeInterval(10 * 60_000)).toEqual({ value: 10, unit: "minute" });
    expect(describeInterval(3 * day)).toEqual({ value: 3, unit: "day" });
    expect(describeInterval(90 * day)).toEqual({ value: 3, unit: "month" });
  });
});
