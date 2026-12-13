import type { CrystallizationEvent, DayStatus } from "./types.js";

export const FULL_MINUTES = 10;
export const MINIMUM_MINUTES = 3;
export const FULL_WORDS = 40;
export const FULL_AUDIO_SECONDS = 30;

export function isFullCrystal(e: CrystallizationEvent): boolean {
  return (e.wordCount ?? 0) >= FULL_WORDS || (e.audioSeconds ?? 0) >= FULL_AUDIO_SECONDS;
}

export function classifyDay(
  agg: { minutes: number; crystals: { full: boolean }[] } | undefined,
): DayStatus {
  if (!agg || agg.crystals.length === 0) return "none";
  if (agg.minutes >= FULL_MINUTES && agg.crystals.some((c) => c.full)) return "full";
  if (agg.minutes >= MINIMUM_MINUTES) return "minimum";
  return "none";
}
