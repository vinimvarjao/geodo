import { computeState } from "./engine.js";
import { DEFAULT_SETTINGS, type GeodoEvent, type Settings } from "./types.js";

export interface BadgeProgress {
  id: string;
  tier?: number;
  earnedAt: number | null;
  progress: number;
  target: number;
}

export const STREAK_TIERS: readonly number[] = [7, 30, 100];

type Counter = (e: GeodoEvent) => boolean;

const COUNT_BADGES: { id: string; target: number; match: Counter }[] = [
  { id: "first_crystal", target: 1, match: (e) => e.type === "crystallization" },
  { id: "explainer", target: 10, match: (e) => e.type === "crystallization" && e.feynman === true },
  { id: "voice", target: 10, match: (e) => e.type === "crystallization" && (e.audioSeconds ?? 0) > 0 },
  { id: "reviewer", target: 100, match: (e) => e.type === "review" },
];

export function computeBadges(
  events: readonly GeodoEvent[],
  now: number,
  settings: Partial<Settings> = {},
): BadgeProgress[] {
  const cfg = { ...DEFAULT_SETTINGS, ...settings };
  const sorted = events
    .map((e, i) => ({ e, i }))
    .filter((x) => x.e.at <= now)
    .sort((a, b) => a.e.at - b.e.at || a.i - b.i)
    .map((x) => x.e);

  const out: BadgeProgress[] = [];
  for (const b of COUNT_BADGES) {
    const matches = sorted.filter(b.match);
    out.push({
      id: b.id,
      earnedAt: matches[b.target - 1]?.at ?? null,
      progress: Math.min(matches.length, b.target),
      target: b.target,
    });
  }

  const longest = computeState(sorted, now, cfg).longestStreak;
  STREAK_TIERS.forEach((target, i) => {
    let earnedAt: number | null = null;
    if (longest >= target) {
      // longestStreak never decreases as events are added: find the first event that reaches it
      let lo = 0;
      let hi = sorted.length - 1;
      while (lo < hi) {
        const mid = (lo + hi) >> 1;
        const at = sorted[mid]!.at;
        if (computeState(sorted.slice(0, mid + 1), at, cfg).longestStreak >= target) hi = mid;
        else lo = mid + 1;
      }
      earnedAt = sorted[lo]!.at;
    }
    out.push({ id: "consistency", tier: i + 1, earnedAt, progress: Math.min(longest, target), target });
  });
  return out;
}
