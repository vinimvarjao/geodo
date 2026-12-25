import { describe, expect, it } from "vitest";
import { crackPath, drawGeode } from "./geode-art";

const branches = (path: string) => path.split("M").length - 1;

describe("geode", () => {
  it("has no crack on a whole stone and branches as reading advances", () => {
    expect(crackPath(0)).toBe("");
    expect([0.2, 0.5, 1].map((p) => branches(crackPath(p)))).toEqual([1, 3, 6]);
    expect(crackPath(1)).not.toMatch(/NaN|undefined/);
  });
  it("keeps ids unique so several geodes can share a page", () => {
    const ids = [drawGeode(true), drawGeode(false)].flatMap((svg) => [...svg.matchAll(/ id="([^"]+)"/g)].map((m) => m[1]));
    expect(new Set(ids).size).toBe(ids.length);
  });
});
