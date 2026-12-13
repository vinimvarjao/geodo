import type { LevelInfo } from "./types.js";

export function xpForLevel(level: number): number {
  return 50 * level * (level - 1);
}

export function levelFromXp(xp: number): LevelInfo {
  const total = Math.max(0, xp);
  let level = Math.max(1, Math.floor((1 + Math.sqrt(1 + (4 * total) / 50)) / 2));
  while (xpForLevel(level + 1) <= total) level++;
  while (level > 1 && xpForLevel(level) > total) level--;
  const base = xpForLevel(level);
  return {
    level,
    xpIntoLevel: total - base,
    xpForNextLevel: xpForLevel(level + 1) - base,
  };
}
