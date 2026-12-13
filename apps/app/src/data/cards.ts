import type { Flashcard } from "@geodo/core";

/**
 * Spaced-repetition cards (owned by the review feature).
 * Contract used by the crystallize feature: call this after a crystal is
 * saved locally; it creates one FSRS card per flashcard, due now.
 */
export async function addCardsFromCrystal(_reflectionId: string, _flashcards: readonly Flashcard[]): Promise<void> {
  throw new Error("not implemented");
}
