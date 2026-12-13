import { describe, expect, it } from "vitest";
import { anchorTranslate, clamp, clampTranslate } from "./zoom";

describe("zoom math", () => {
  it("keeps scaled content covering the viewport", () => {
    expect(clampTranslate(50, 400, 2)).toBe(0);
    expect(clampTranslate(-900, 400, 2)).toBe(-400);
    expect(clampTranslate(-120, 400, 2)).toBe(-120);
  });

  it("keeps the anchor point under the fingers", () => {
    const scale = 2;
    const anchor = 100;
    const at = 150;
    expect(anchor * scale + anchorTranslate(at, anchor, scale)).toBe(at);
  });

  it("clamps values", () => {
    expect(clamp(7, 1, 5)).toBe(5);
    expect(clamp(0, 1, 5)).toBe(1);
  });
});
