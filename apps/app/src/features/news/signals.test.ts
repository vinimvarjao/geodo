import type { NewsSignal } from "@geodo/client";
import { describe, expect, it } from "vitest";
import { ActiveTimer, WatchTracker } from "./active-time";
import { ImpressionTracker, SignalQueue } from "./signals";

describe("ImpressionTracker", () => {
  it("fires after one second at half visibility, once", () => {
    const t = new ImpressionTracker();
    t.update("a", 0.6, 0);
    expect(t.due(500)).toEqual([]);
    expect(t.due(1000)).toEqual(["a"]);
    t.update("a", 0.9, 1100);
    expect(t.due(5000)).toEqual([]);
  });
  it("resets when visibility drops below half", () => {
    const t = new ImpressionTracker();
    t.update("a", 0.7, 0);
    t.update("a", 0.3, 600);
    t.update("a", 0.7, 800);
    expect(t.due(1500)).toEqual([]);
    expect(t.due(1800)).toEqual(["a"]);
  });
  it("tracks items independently", () => {
    const t = new ImpressionTracker();
    t.update("a", 1, 0);
    t.update("b", 0.5, 400);
    expect(t.due(1000)).toEqual(["a"]);
    expect(t.due(1400)).toEqual(["b"]);
  });
  it("forget cancels a pending impression", () => {
    const t = new ImpressionTracker();
    t.update("a", 1, 0);
    t.forget("a");
    expect(t.due(2000)).toEqual([]);
  });
});

describe("SignalQueue", () => {
  it("sends batches no larger than the limit, in order", async () => {
    const sent: NewsSignal[][] = [];
    const q = new SignalQueue(async (b) => (sent.push(b), true), 3);
    for (let i = 0; i < 7; i++) q.push("impression", `i${i}`);
    expect(q.full).toBe(true);
    await q.flush();
    expect(sent.map((b) => b.length)).toEqual([3, 3, 1]);
    expect(sent.flat().map((s) => s.itemId)).toEqual(["i0", "i1", "i2", "i3", "i4", "i5", "i6"]);
    expect(q.size).toBe(0);
  });
  it("keeps signals when sending fails and retries later", async () => {
    let up = false;
    const q = new SignalQueue(async () => up);
    q.push("open", "x");
    q.push("read", "x", 42);
    await q.flush();
    expect(q.size).toBe(2);
    up = true;
    await q.flush();
    expect(q.size).toBe(0);
  });
  it("treats a throwing sender as a failure", async () => {
    const q = new SignalQueue(async () => {
      throw new Error("offline");
    });
    q.push("save", "x", 1);
    await q.flush();
    expect(q.size).toBe(1);
  });
  it("drops the oldest signals past the cap and omits undefined values", async () => {
    const sent: NewsSignal[][] = [];
    const q = new SignalQueue(async (b) => (sent.push(b), true), 50, 3);
    for (let i = 0; i < 5; i++) q.push("impression", `i${i}`);
    await q.flush();
    expect(sent[0]?.map((s) => s.itemId)).toEqual(["i2", "i3", "i4"]);
    expect("value" in sent[0]![0]!).toBe(false);
  });
});

describe("ActiveTimer", () => {
  it("counts visible, recently active time only", () => {
    const t = new ActiveTimer(0);
    expect(t.seconds(30_000)).toBe(30);
    t.setVisible(false, 30_000);
    expect(t.seconds(300_000)).toBe(30);
    t.setVisible(true, 300_000);
    expect(t.seconds(300_000 + 10_000)).toBe(40);
  });
  it("stops counting after the activity window", () => {
    const t = new ActiveTimer(0);
    expect(t.seconds(10 * 60_000)).toBe(120);
    t.activity(10 * 60_000);
    expect(t.seconds(10 * 60_000 + 20_000)).toBe(140);
  });
  it("takes whole minutes and rounds the remainder on request", () => {
    const t = new ActiveTimer(0);
    t.activity(90_000);
    expect(t.takeMinutes(90_000)).toBe(1);
    expect(t.takeRoundedMinutes(90_000)).toBe(1);
    expect(t.takeRoundedMinutes(90_000)).toBe(0);
  });
});

describe("WatchTracker", () => {
  it("accumulates playing time and ignores seeks and pauses", () => {
    const w = new WatchTracker();
    w.sample(10, true);
    w.sample(11, true);
    w.sample(12, true);
    w.sample(100, true);
    w.sample(101, true);
    expect(w.seconds).toBe(3);
    w.sample(102, false);
    w.sample(103, true);
    expect(w.seconds).toBe(3);
    expect(w.fraction(30)).toBeCloseTo(0.1);
    expect(w.fraction(0)).toBe(0);
  });
  it("hands out minutes without double counting", () => {
    const w = new WatchTracker();
    for (let s = 0; s <= 130; s++) w.sample(s, true);
    expect(w.takeMinutes()).toBe(2);
    expect(w.takeMinutes()).toBe(0);
    expect(w.takeMinutes(true)).toBe(0);
  });
});
