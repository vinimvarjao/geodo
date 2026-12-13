import { describe, expect, it } from "vitest";
import { ReadingTracker } from "./reading-tracker";

const MIN = 60_000;

describe("ReadingTracker", () => {
  it("counts minutes with steady interaction", () => {
    const t = new ReadingTracker(0);
    for (let i = 1; i <= 5; i++) t.activity(i * MIN);
    expect(t.takeMinutes(5 * MIN)).toBe(5);
  });
  it("stops counting after 2 minutes of inactivity", () => {
    const t = new ReadingTracker(0);
    expect(t.takeMinutes(10 * MIN)).toBe(2);
  });
  it("does not count hidden time", () => {
    const t = new ReadingTracker(0);
    t.setVisible(false, MIN);
    t.setVisible(true, 30 * MIN);
    expect(t.takeMinutes(30 * MIN)).toBe(1);
  });
  it("keeps the remainder between takes", () => {
    const t = new ReadingTracker(0);
    t.activity(MIN * 0.75);
    t.activity(MIN * 1.5);
    expect(t.takeMinutes(1.5 * MIN)).toBe(1);
    t.activity(2 * MIN);
    expect(t.takeMinutes(2 * MIN)).toBe(1);
  });
});
