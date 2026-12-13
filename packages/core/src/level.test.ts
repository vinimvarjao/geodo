import { describe, expect, it } from "vitest";
import { levelFromXp, xpForLevel } from "./index.js";

describe("level curve", () => {
  it("is monotonic and consistent with thresholds", () => {
    let prev = 1;
    for (let xp = 0; xp < 20000; xp += 7) {
      const { level } = levelFromXp(xp);
      expect(level).toBeGreaterThanOrEqual(prev);
      expect(xpForLevel(level)).toBeLessThanOrEqual(xp);
      expect(xpForLevel(level + 1)).toBeGreaterThan(xp);
      prev = level;
    }
  });
  it("reports progress", () => {
    expect(levelFromXp(150)).toEqual({ level: 2, xpIntoLevel: 50, xpForNextLevel: 200 });
  });
});
