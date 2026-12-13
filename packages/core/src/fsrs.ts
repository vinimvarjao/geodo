import { createEmptyCard, fsrs, type Card, type Grade } from "ts-fsrs";

export type { Card };

const scheduler = fsrs();

export function newCard(now: Date | number): Card {
  return createEmptyCard(new Date(now));
}

export function reviewCard(card: Card, rating: 1 | 2 | 3 | 4, now: Date | number): Card {
  return scheduler.next(card, new Date(now), rating as Grade).card;
}

export function retrievability(card: Card, now: Date | number): number {
  if (card.reps === 0) return 0;
  return scheduler.retrievability(card, new Date(now));
}

export function crystalShine(cards: readonly Card[], now: Date | number): number {
  if (cards.length === 0) return 0;
  let sum = 0;
  for (const c of cards) sum += retrievability(c, now);
  return Math.min(1, Math.max(0, sum / cards.length));
}
