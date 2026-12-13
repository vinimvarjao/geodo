import { crystalShine, newCard, reviewCard, type Card, type Flashcard } from "@geodo/core";
import { db } from "./db";
import { appendEvent } from "./events";
import { deserializeFsrs, serializeFsrs } from "./fsrs-codec";
import * as hlc from "./hlc";
import type { CardRow } from "./types";

export type Rating = 1 | 2 | 3 | 4;
export const RATINGS: readonly Rating[] = [1, 2, 3, 4];

export const cardState = (row: CardRow, fallbackNow = row.createdAt): Card => deserializeFsrs(row.fsrs, fallbackNow);

/**
 * Creates one FSRS card per flashcard, due now. Call it after a crystal is
 * saved locally; the cards then travel with the next sync.
 */
export async function addCardsFromCrystal(reflectionId: string, flashcards: readonly Flashcard[], now = Date.now()): Promise<void> {
  if (flashcards.length === 0) return;
  const rows: CardRow[] = flashcards.map((f) => {
    const card = newCard(now);
    return {
      id: crypto.randomUUID(),
      reflectionId,
      front: f.front,
      back: f.back,
      fsrs: serializeFsrs(card),
      due: card.due.getTime(),
      createdAt: now,
      hlc: hlc.now(),
      dirty: 1,
    };
  });
  await db.cards.bulkAdd(rows);
}

export async function listCards(): Promise<CardRow[]> {
  return (await db.cards.toArray()).filter((c) => c.deletedAt === undefined);
}

/** Cards whose due time has arrived, oldest first. */
export async function dueCards(now = Date.now()): Promise<CardRow[]> {
  const rows = await db.cards.where("due").belowOrEqual(now).sortBy("due");
  return rows.filter((c) => c.deletedAt === undefined);
}

export async function countDueCards(now = Date.now()): Promise<number> {
  return (await dueCards(now)).length;
}

/** Applies a rating: reschedules the card and records the review event. Returns the updated row. */
export async function rateCard(cardId: string, rating: Rating, now = Date.now()): Promise<CardRow | undefined> {
  return db.transaction("rw", [db.cards, db.events], async () => {
    const row = await db.cards.get(cardId);
    if (!row || row.deletedAt !== undefined) return undefined;
    const next = reviewCard(cardState(row, now), rating, now);
    const updated: CardRow = { ...row, fsrs: serializeFsrs(next), due: next.due.getTime(), hlc: hlc.now(), dirty: 1 };
    await db.cards.put(updated);
    await appendEvent({ type: "review", at: now, cardId, rating });
    return updated;
  });
}

/** Milliseconds until the next review for each rating, for the answer buttons. */
export function previewIntervals(row: CardRow, now = Date.now()): Record<Rating, number> {
  const card = cardState(row, now);
  const out = {} as Record<Rating, number>;
  for (const r of RATINGS) out[r] = Math.max(0, reviewCard(card, r, now).due.getTime() - now);
  return out;
}

export type IntervalUnit = "minute" | "hour" | "day" | "month" | "year";

export function describeInterval(ms: number): { value: number; unit: IntervalUnit } {
  const minute = 60_000;
  const hour = 60 * minute;
  const day = 24 * hour;
  if (ms < hour) return { value: Math.max(1, Math.round(ms / minute)), unit: "minute" };
  if (ms < day) return { value: Math.round(ms / hour), unit: "hour" };
  if (ms < 30 * day) return { value: Math.round(ms / day), unit: "day" };
  if (ms < 365 * day) return { value: Math.round(ms / (30 * day)), unit: "month" };
  return { value: Math.round((ms / (365 * day)) * 10) / 10, unit: "year" };
}

/** Overall crystal brightness (0..1) from the memory strength of every card. */
export async function currentShine(now = Date.now()): Promise<number> {
  const rows = await listCards();
  return crystalShine(rows.map((r) => cardState(r, now)), now);
}

