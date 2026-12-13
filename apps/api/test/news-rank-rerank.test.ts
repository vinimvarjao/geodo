import { describe, expect, it } from "vitest";
import { NEWS_TOPICS } from "@geodo/client";
import { mulberry32 } from "../src/news/rank/math.js";
import { rankFeed, slotPattern, targetDistribution, type Cand, type RankInput } from "../src/news/rank/rerank.js";
import { axisVec } from "./news-rank-helpers.js";

let n = 0;
const cand = (over: Partial<Cand> & { e: number[] }): Cand => ({
  id: `c${n++}`,
  sourceId: "s1",
  topic: "politics",
  bias: null,
  hoursOld: 2,
  eventId: null,
  impressions: 0,
  ...over,
});

const input = (cands: Cand[], over: Partial<RankInput> = {}): RankInput => ({
  cands,
  centroids: [{ v: axisVec(0), mass: 1, n: 3 }],
  sourceArms: {},
  topicArms: {},
  refs: [],
  topicCounts: {},
  declaredTopics: [],
  lambda: 0.35,
  epsilon: 0.3,
  kind: "article",
  pageSize: 20,
  total: 20,
  rng: mulberry32(7),
  ...over,
});

describe("slot pattern", () => {
  it("reserves ~35% of a 20-item page at fixed, interleaved positions", () => {
    const p = slotPattern(20);
    const kinds = p.filter(Boolean);
    expect(kinds.filter((k) => k === "serendipity")).toHaveLength(3);
    expect(kinds.filter((k) => k === "other_lens")).toHaveLength(3);
    expect(kinds.filter((k) => k === "wildcard")).toHaveLength(1);
    expect(p.slice(0, 3).every((x) => x === null)).toBe(true);
    const pos = p.flatMap((k, i) => (k ? [i] : []));
    expect(Math.min(...pos.slice(1).map((x, i) => x - pos[i]!))).toBeGreaterThanOrEqual(1);
    expect(pos[pos.length - 1]).toBeLessThan(20);
  });
});

describe("rankFeed", () => {
  it("fills the quotas on a page when candidates exist", () => {
    const cands: Cand[] = [];
    for (let i = 0; i < 40; i++) {
      cands.push(
        cand({
          e: axisVec(i < 14 ? 0 : 20 + i, i, i < 14 ? 0.15 : 0),
          topic: NEWS_TOPICS[i % NEWS_TOPICS.length]!,
          bias: i % 2 ? 0.8 : -0.8,
          eventId: `ev${i % 6}`,
        }),
      );
    }
    const r = rankFeed(input(cands, { refs: [{ id: "ref", e: axisVec(0), bias: -0.8, eventId: "ev1" }] }));
    expect(r).toHaveLength(20);
    const count = (s: string) => r.filter((x) => x.slot === s).length;
    expect(count("serendipity")).toBeGreaterThanOrEqual(2);
    expect(count("other_lens")).toBeGreaterThanOrEqual(1);
    expect(count("wildcard")).toBe(1);
    expect(count("affinity")).toBeGreaterThanOrEqual(12);
    expect(new Set(r.map((x) => x.id)).size).toBe(20);
    // reserved slots sit at the fixed positions
    const pattern = slotPattern(20);
    r.forEach((x, i) => {
      if (pattern[i] === "serendipity") expect(x.slot).toBe("serendipity");
    });
  });

  it("MMR keeps near-duplicates apart", () => {
    const dupA = cand({ e: axisVec(0), sourceId: "s1" });
    const dupB = cand({ e: axisVec(0), sourceId: "s1" });
    const others = [1, 2, 3].map((k) => cand({ e: axisVec(0, k, 0.3), topic: "politics" }));
    const r = rankFeed(input([dupA, dupB, ...others], { pageSize: 3, total: 3, lambda: 0.6 }));
    const ids = r.map((x) => x.id);
    expect(ids.filter((id) => id === dupA.id || id === dupB.id).length).toBeLessThanOrEqual(1);
  });

  it("other_lens picks the opposite-bias item of the same event and fills pairedWith", () => {
    const read = { id: "read-1", e: axisVec(5), bias: -0.8, eventId: "story" };
    const sameSide = cand({ e: axisVec(5, 6, 0.02), bias: -0.7, eventId: "story" });
    const opposite = cand({ e: axisVec(5, 7, 0.05), bias: 0.8, eventId: "story" });
    const unrelated = [0, 1, 2, 3, 4, 8, 9, 10].map((k) => cand({ e: axisVec(100 + k * 5), bias: 0.9, topic: "science" }));
    const r = rankFeed(input([sameSide, opposite, ...unrelated], { refs: [read], pageSize: 8, total: 8 }));
    const lens = r.find((x) => x.slot === "other_lens");
    expect(lens?.id).toBe(opposite.id);
    expect(lens?.pairedWithId).toBe("read-1");
  });

  it("falls back to affinity when a slot cannot be filled", () => {
    const cands = Array.from({ length: 10 }, (_, i) => cand({ e: axisVec(i, i + 1, 0.4), bias: null }));
    const r = rankFeed(input(cands, { pageSize: 10, total: 10 }));
    expect(r).toHaveLength(10);
    expect(r.filter((x) => x.slot === "other_lens")).toHaveLength(0);
  });

  it("calibration pulls the topic mix toward the target distribution", () => {
    const cands: Cand[] = [];
    for (let i = 0; i < 12; i++) cands.push(cand({ e: axisVec(i, 40 + i, 0.5), topic: "politics" }));
    for (let i = 0; i < 12; i++) cands.push(cand({ e: axisVec(60 + i, 80 + i, 0.5), topic: "science" }));
    const arms = { politics: { a: 200, b: 200 }, science: { a: 200, b: 200 } };
    const byId = new Map(cands.map((c) => [c.id, c.topic]));
    const sci = (r: { id: string }[]) => r.filter((x) => byId.get(x.id) === "science").length / r.length;
    const run = (topicCounts: Record<string, number>, declaredTopics: ("science" | "politics")[]) =>
      rankFeed(input(cands, { topicCounts, declaredTopics, topicArms: arms, sourceArms: { s1: { a: 200, b: 200 } }, pageSize: 3, total: 12, centroids: [], lambda: 0.6, epsilon: 0.15 }));
    const scienceHeavy = sci(run({ science: 40 }, ["science"]));
    const politicsHeavy = sci(run({ politics: 40 }, ["politics"]));
    expect(scienceHeavy).toBeGreaterThan(politicsHeavy);
    expect(scienceHeavy).toBeGreaterThanOrEqual(0.5);
    expect(politicsHeavy).toBeLessThanOrEqual(0.5);
  });

  it("target distribution blends history with a uniform over declared + adjacent topics", () => {
    const p = targetDistribution({ science: 10 }, ["science"], 0.3);
    expect(p.reduce((a, b) => a + b, 0)).toBeCloseTo(1, 9);
    const i = (t: string) => (NEWS_TOPICS as readonly string[]).indexOf(t);
    expect(p[i("science")]).toBeGreaterThan(p[i("technology")]!);
    expect(p[i("technology")]).toBeGreaterThan(p[i("sports")]!);
  });
});
