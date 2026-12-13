import { describe, expect, it } from "vitest";
import {
  bubbleIndex,
  decayBeta,
  emaAlpha,
  mulberry32,
  normalizedEntropy,
  sampleBeta,
  signalReward,
  simFromCos,
  softmax,
  updateBeta,
  updateCentroid,
  cosine,
} from "../src/news/rank/math.js";
import { applySignal, emptyState, epsilonFor, lambdaFor, MAX_CENTROIDS, syncColdStart } from "../src/news/rank/model.js";
import { axisVec } from "./news-rank-helpers.js";

describe("rank math", () => {
  it("EMA rate decays from 0.1 toward 0.05", () => {
    expect(emaAlpha(0)).toBeCloseTo(0.1, 5);
    expect(emaAlpha(100)).toBeCloseTo(0.05, 2);
    expect(emaAlpha(5)).toBeLessThan(emaAlpha(1));
  });

  it("centroid moves toward a rewarded embedding and away from a rejected one", () => {
    const c = axisVec(0);
    const e = axisVec(1);
    const toward = updateCentroid(c, e, 1, 0.1);
    const away = updateCentroid(c, e, -1, 0.1);
    expect(cosine(toward, e)).toBeGreaterThan(cosine(c, e));
    expect(cosine(away, e)).toBeLessThan(cosine(c, e));
    expect(Math.hypot(...toward)).toBeCloseTo(1, 6);
  });

  it("Beta updates are conjugate-style and decay toward the prior", () => {
    expect(updateBeta({ a: 1, b: 1 }, 0.8)).toEqual({ a: 1.8, b: 1 });
    expect(updateBeta({ a: 1, b: 1 }, -0.5)).toEqual({ a: 1, b: 1.5 });
    const d = decayBeta({ a: 11, b: 1 }, 1);
    expect(d.a).toBeCloseTo(1 + 10 * 0.98, 6);
    expect(d.b).toBeCloseTo(1, 6);
    expect(decayBeta({ a: 11, b: 3 }, 0)).toEqual({ a: 11, b: 3 });
  });

  it("Beta sampling concentrates around the mean", () => {
    const rng = mulberry32(1);
    const xs = Array.from({ length: 2000 }, () => sampleBeta(rng, 8, 2));
    expect(xs.reduce((a, b) => a + b, 0) / xs.length).toBeCloseTo(0.8, 1);
  });

  it("maps signals to rewards in [-1, 1]", () => {
    expect(signalReward("open", undefined, null)).toBe(0.2);
    expect(signalReward("save", undefined, null)).toBe(0.8);
    expect(signalReward("crystallized", undefined, null)).toBe(1);
    expect(signalReward("dismiss", undefined, null)).toBe(-0.5);
    expect(signalReward("less_like_this", undefined, null)).toBe(-1);
    expect(signalReward("impression", undefined, null)).toBe(0);
    expect(signalReward("watch", 0.6, null)).toBe(0.6);
    expect(signalReward("watch", 0.2, null)).toBeLessThan(0.6);
    expect(signalReward("read", 90, 5000)).toBeCloseTo(0.8, 6);
    expect(signalReward("read", 3, 5000)).toBe(0);
    // capped at the estimated reading time of a short article (~26 s for 100 words)
    expect(signalReward("read", 600, 100)).toBeCloseTo(0.8, 6);
  });

  it("variety maps to lambda and epsilon", () => {
    expect(lambdaFor(0)).toBeCloseTo(0.2);
    expect(lambdaFor(1)).toBeCloseTo(0.6);
    expect(epsilonFor(0)).toBeCloseTo(0.15);
    expect(epsilonFor(1)).toBeCloseTo(0.45);
  });

  it("softmax sums to one and entropy is normalized", () => {
    expect(softmax([1, 2, 3]).reduce((a, b) => a + b, 0)).toBeCloseTo(1, 9);
    expect(normalizedEntropy([5, 5, 5, 5], 4)).toBeCloseTo(1, 9);
    expect(normalizedEntropy([20, 0, 0, 0], 4)).toBe(0);
    expect(simFromCos(1)).toBe(1);
    expect(simFromCos(0.5)).toBe(0);
  });

  it("bubble index is monotone: narrow diet scores higher than a varied one", () => {
    const narrow = bubbleIndex({ topicEntropy: 0.1, sourceEntropy: 0.1, biasMean: 0.8, biasStd: 0.05, availableBiasMean: 0 });
    const mid = bubbleIndex({ topicEntropy: 0.5, sourceEntropy: 0.5, biasMean: 0.4, biasStd: 0.25, availableBiasMean: 0 });
    const varied = bubbleIndex({ topicEntropy: 0.95, sourceEntropy: 0.9, biasMean: 0, biasStd: 0.6, availableBiasMean: 0 });
    expect(narrow).toBeGreaterThan(mid);
    expect(mid).toBeGreaterThan(varied);
    expect(narrow).toBeGreaterThan(0.6);
    expect(varied).toBeLessThan(0.2);
    for (const x of [narrow, mid, varied]) expect(x).toBeGreaterThanOrEqual(0);
  });
});

describe("model state", () => {
  const prototypes = { science: axisVec(10), sports: axisVec(20), health: axisVec(30) };
  const base = { ...emptyState(), prototypes };

  it("cold start seeds a centroid and weak prior per declared topic", () => {
    const s = syncColdStart(base, { topics: ["science", "sports"], variety: 0.3 });
    expect(s.centroids.map((c) => c.seed)).toEqual(["science", "sports"]);
    expect(s.topics.science).toEqual({ a: 2, b: 1 });
    // idempotent, and untouched seeds of dropped topics are removed
    expect(syncColdStart(s, { topics: ["science", "sports"], variety: 0.3 }).centroids).toHaveLength(2);
    expect(syncColdStart(s, { topics: ["science"], variety: 0.3 }).centroids.map((c) => c.seed)).toEqual(["science"]);
  });

  it("a positive signal pulls the nearest centroid and updates source/topic arms", () => {
    const s0 = syncColdStart(base, { topics: ["science"], variety: 0.3 });
    const e = axisVec(10, 11, 0.2);
    const before = cosine(s0.centroids[0]!.v, e);
    const s1 = applySignal(s0, { embedding: e, sourceId: "src", topic: "science" }, 0.8);
    expect(cosine(s1.centroids[0]!.v, e)).toBeGreaterThan(before);
    expect(s1.centroids[0]!.n).toBe(1);
    expect(s1.sources.src).toEqual({ a: 1.8, b: 1 });
    expect(s1.topics.science!.a).toBeCloseTo(2.8);
    const s2 = applySignal(s1, { embedding: e, sourceId: "src", topic: "science" }, -1);
    expect(s2.sources.src!.b).toBe(2);
  });

  it("a far-away positive signal opens a new cluster, capped at 12", () => {
    let s = syncColdStart(base, { topics: ["science"], variety: 0.3 });
    for (let k = 0; k < 20; k++) s = applySignal(s, { embedding: axisVec(100 + k * 3), sourceId: "a", topic: null }, 0.8);
    expect(s.centroids.length).toBe(MAX_CENTROIDS);
  });
});
