import { NEWS_TOPICS, type FeedSlot, type NewsTopic } from "@geodo/client";
import {
  SIM,
  clamp,
  sim,
  klDivergence,
  mean,
  sampleBeta,
  softmax,
  std,
  toDistribution,
  type BetaArm,
  type Rng,
} from "./math.js";
import type { Centroid } from "./model.js";

/** Re-ranking constants (spec section 3.5/3.6). lambda and epsilon are derived from the variety setting. */
export const PARAMS = {
  rho: 1,
  mu: 0.5,
  nu: 0.4,
  eta: 0.15,
  /** Calibration smoothing q~ = (1-a) q + a p. */
  calSmoothing: 0.01,
  /** Softmax temperature over normalized centroid weights. */
  weightTemp: 0.25,
  freshTau: { article: 24, video: 96 },
  freshExp: 0.3,
  /** S multiplier per prior impression of the same item. */
  impressionDecay: 0.85,
  lensBias: 0.5,
  quality: 1,
} as const;

export interface Cand {
  id: string;
  sourceId: string;
  topic: string | null;
  bias: number | null;
  e: number[];
  hoursOld: number;
  eventId: string | null;
  impressions: number;
}

export interface Ref {
  id: string;
  e: number[];
  bias: number | null;
  eventId: string | null;
}

export interface RankInput {
  cands: Cand[];
  centroids: Centroid[];
  sourceArms: Record<string, BetaArm>;
  topicArms: Record<string, BetaArm>;
  /** Items the user opened/read recently (anchors for other_lens). */
  refs: Ref[];
  /** Consumed-topic counts (28 d). */
  topicCounts: Record<string, number>;
  declaredTopics: NewsTopic[];
  lambda: number;
  epsilon: number;
  kind: "article" | "video";
  pageSize: number;
  total: number;
  rng: Rng;
}

export interface Ranked {
  id: string;
  slot: FeedSlot;
  pairedWithId: string | null;
}

/** Topics near each declared interest, used to widen the calibration target. */
export const ADJACENT: Record<NewsTopic, NewsTopic[]> = {
  politics: ["economy", "world", "opinion"],
  economy: ["business", "politics", "world"],
  world: ["politics", "economy", "environment"],
  science: ["technology", "health", "environment"],
  technology: ["science", "business", "education"],
  health: ["science", "education", "environment"],
  culture: ["opinion", "education", "sports"],
  sports: ["culture", "health", "business"],
  education: ["science", "culture", "technology"],
  environment: ["science", "world", "health"],
  business: ["economy", "technology", "world"],
  opinion: ["politics", "culture", "economy"],
};

const T = NEWS_TOPICS.length;
const topicIndex = (t: string | null) => (t ? (NEWS_TOPICS as readonly string[]).indexOf(t) : -1);

/** p_target = (1-eps) p_hist + eps p_uniform(declared + adjacent topics, or all topics when none declared). */
export function targetDistribution(topicCounts: Record<string, number>, declared: NewsTopic[], epsilon: number): number[] {
  const hist = toDistribution(
    NEWS_TOPICS.map((t) => (topicCounts[t] ?? 0) + (declared.includes(t) ? 1 : 0)),
    0.05,
  );
  const wide = new Set<string>();
  for (const d of declared) {
    wide.add(d);
    for (const a of ADJACENT[d]) wide.add(a);
  }
  const uni = NEWS_TOPICS.map((t) => (wide.size === 0 || wide.has(t) ? 1 : 0));
  const us = uni.reduce((a: number, b: number) => a + b, 0);
  return hist.map((h, i) => (1 - epsilon) * h + (epsilon * uni[i]!) / us);
}

/** KL(p || q~) for a topic-count vector; q~ = (1-a) q + a p. */
export function calibrationKL(p: number[], counts: number[], a = PARAMS.calSmoothing): number {
  const total = counts.reduce((x, y) => x + y, 0);
  const q = total > 0 ? counts.map((c) => c / total) : p;
  return klDivergence(p, q.map((x, i) => (1 - a) * x + a * p[i]!));
}

/** Bias spectrum value of a list: -|mean| + min(std, 0.5) over items with a known lean. */
export function biasSpectrum(biases: number[]): number {
  if (biases.length === 0) return 0;
  return -Math.abs(mean(biases)) + Math.min(std(biases), 0.5);
}

function pagePattern(n: number): (FeedSlot | null)[] {
  const nSer = Math.round(0.15 * n);
  const nLens = Math.round(0.15 * n);
  const nWild = n >= 8 ? Math.max(1, Math.round(0.05 * n)) : 0;
  const counts: Record<string, number> = { other_lens: nLens, serendipity: nSer, wildcard: nWild };
  const order: FeedSlot[] = [];
  const cycle: FeedSlot[] = ["other_lens", "serendipity", "wildcard"];
  while (counts.other_lens! + counts.serendipity! + counts.wildcard! > 0) {
    for (const k of cycle) if (counts[k]! > 0) (counts[k] = counts[k]! - 1), order.push(k);
  }
  const pattern: (FeedSlot | null)[] = new Array(n).fill(null);
  const r = order.length;
  const start = Math.min(3, Math.max(0, n - 1));
  let last = start - 1;
  order.forEach((kind, j) => {
    let pos = start + Math.round((j * (n - start - 1)) / Math.max(r, 1));
    if (pos <= last) pos = last + 1;
    if (pos < n) {
      pattern[pos] = kind;
      last = pos;
    }
  });
  return pattern;
}

/** Positions (0-based) reserved for non-affinity slots in a page of n. Exposed for tests. */
export const slotPattern = pagePattern;

export function rankFeed(inp: RankInput): Ranked[] {
  const { cands, rng } = inp;
  const tau = PARAMS.freshTau[inp.kind];
  const maxMass = Math.max(1e-9, ...inp.centroids.map((c) => c.mass));
  const cw = softmax(
    inp.centroids.map((c) => c.mass / maxMass),
    PARAMS.weightTemp,
  );
  const topCluster = new Set(
    inp.centroids
      .map((c, i) => [c.mass, i] as const)
      .sort((a, b) => b[0] - a[0])
      .slice(0, 3)
      .map((x) => x[1]),
  );

  // Thompson samples, one per arm so every item of a source/topic shares the draw.
  const thetaS = new Map<string, number>();
  const thetaT = new Map<string, number>();
  const sampleS = (id: string) => {
    if (!thetaS.has(id)) thetaS.set(id, sampleBeta(rng, inp.sourceArms[id]?.a ?? 1, inp.sourceArms[id]?.b ?? 1));
    return thetaS.get(id)!;
  };
  const sampleT = (t: string | null) => {
    if (!t) return 0.5;
    if (!thetaT.has(t)) thetaT.set(t, sampleBeta(rng, inp.topicArms[t]?.a ?? 1, inp.topicArms[t]?.b ?? 1));
    return thetaT.get(t)!;
  };

  interface Scored extends Cand {
    S: number;
    nov: number;
    explore: number;
    outside: boolean;
    maxSim: number;
    ti: number;
  }
  const pool: Scored[] = cands.map((c) => {
    const sims = inp.centroids.map((k) => sim(c.e, k.v));
    const aff = inp.centroids.length ? sims.reduce((s, x, i) => s + cw[i]! * x, 0) : 0.5;
    const rel = clamp(0.6 * aff + 0.2 * sampleS(c.sourceId) + 0.2 * sampleT(c.topic), 0, 1);
    const fresh = Math.exp(-c.hoursOld / tau);
    const base = Math.pow(fresh, PARAMS.freshExp) * PARAMS.quality;
    const maxTop = Math.max(-1, ...sims.filter((_, i) => topCluster.has(i)));
    return {
      ...c,
      S: rel * base * Math.pow(PARAMS.impressionDecay, c.impressions),
      nov: inp.centroids.length ? clamp(1 - Math.max(...sims), 0, 1) : 0,
      explore: ((sampleS(c.sourceId) + sampleT(c.topic)) / 2) * base,
      outside: inp.centroids.length === 0 || maxTop < SIM.outside,
      maxSim: 0,
      ti: topicIndex(c.topic),
    };
  });

  const target = targetDistribution(inp.topicCounts, inp.declaredTopics, inp.epsilon);
  const listCounts = new Array<number>(T).fill(0);
  const listBias: number[] = [];
  const chosen: Scored[] = [];
  const out: Ranked[] = [];
  const lambda = inp.lambda;

  const take = (c: Scored, slot: FeedSlot, pairedWithId: string | null) => {
    pool.splice(pool.indexOf(c), 1);
    chosen.push(c);
    if (c.ti >= 0) listCounts[c.ti]!++;
    if (c.bias !== null) listBias.push(c.bias);
    for (const o of pool) o.maxSim = Math.max(o.maxSim, sim(o.e, c.e));
    out.push({ id: c.id, slot, pairedWithId });
  };

  // Items that reframe something the user read are held back for other_lens slots while any remain.
  const lensEligible = new Set<string>();
  for (const c of pool) {
    if (c.bias === null) continue;
    for (const r of inp.refs) {
      if (r.bias === null || r.id === c.id || Math.abs(c.bias - r.bias) < PARAMS.lensBias) continue;
      if ((c.eventId !== null && c.eventId === r.eventId) || sim(c.e, r.e) >= SIM.lens) lensEligible.add(c.id);
    }
  }
  const pagePat = pagePattern(inp.pageSize);
  let lensLeft = Array.from({ length: inp.total }, (_, i) => pagePat[i % inp.pageSize]).filter((k) => k === "other_lens").length;

  const pickAffinity = (): Scored | null => {
    if (pool.length === 0) return null;
    const open = lensLeft > 0 ? pool.filter((c) => !lensEligible.has(c.id)) : pool;
    const considered = open.length > 0 ? open : pool;
    const klBefore = calibrationKL(target, listCounts);
    const bBefore = biasSpectrum(listBias);
    let best: Scored | null = null;
    let bestJ = -Infinity;
    for (const c of considered) {
      let dCal = 0;
      if (c.ti >= 0) {
        listCounts[c.ti]!++;
        dCal = klBefore - calibrationKL(target, listCounts);
        listCounts[c.ti]!--;
      }
      const dBias = c.bias === null ? 0 : biasSpectrum([...listBias, c.bias]) - bBefore;
      const div = chosen.length ? 1 - c.maxSim : 1;
      const J =
        (1 - lambda) * c.S + lambda * (PARAMS.rho * div + PARAMS.mu * dCal + PARAMS.nu * dBias) + PARAMS.eta * c.nov;
      if (J > bestJ) {
        bestJ = J;
        best = c;
      }
    }
    return best;
  };

  const pickSerendipity = (): Scored | null => {
    let best: Scored | null = null;
    let bestV = -Infinity;
    for (const c of pool) {
      if (!c.outside) continue;
      const v = c.explore * (1 - 0.5 * Math.max(0, c.maxSim));
      if (v > bestV) (bestV = v), (best = c);
    }
    return best;
  };

  const pickLens = (): [Scored, string] | null => {
    const refs: Ref[] = [...inp.refs, ...chosen.map((c) => ({ id: c.id, e: c.e, bias: c.bias, eventId: c.eventId }))];
    let best: [Scored, string] | null = null;
    let bestV = -Infinity;
    for (const c of pool) {
      if (c.bias === null) continue;
      for (const r of refs) {
        if (r.bias === null || r.id === c.id || Math.abs(c.bias - r.bias) < PARAMS.lensBias) continue;
        const sameEvent = c.eventId !== null && c.eventId === r.eventId;
        const cos = sim(c.e, r.e);
        if (!sameEvent && cos < SIM.lens) continue;
        const v = cos + (sameEvent ? 0.5 : 0) + 0.1 * c.S;
        if (v > bestV) (bestV = v), (best = [c, r.id]);
      }
    }
    return best;
  };

  const pickWildcard = (): Scored | null => {
    const withTopic = pool.filter((c) => c.ti >= 0);
    if (withTopic.length === 0) return null;
    const seen = (c: Scored) => inp.topicCounts[c.topic!] ?? 0;
    const minSeen = Math.min(...withTopic.map(seen));
    if (minSeen > 1) return null;
    const group = withTopic.filter((c) => seen(c) === minSeen);
    return group[Math.floor(rng() * group.length)] ?? null;
  };

  const total = Math.min(inp.total, pool.length);
  const pattern = pagePattern(inp.pageSize);
  while (out.length < total && pool.length > 0) {
    const pos = out.length % inp.pageSize;
    const want = pattern[pos] ?? null;
    if (want === "other_lens") {
      const m = pickLens();
      if (m) {
        lensLeft--;
        take(m[0], "other_lens", m[1]);
        continue;
      }
      lensLeft--;
    } else if (want === "serendipity") {
      const c = pickSerendipity();
      if (c) {
        take(c, "serendipity", null);
        continue;
      }
    } else if (want === "wildcard") {
      const c = pickWildcard();
      if (c) {
        take(c, "wildcard", null);
        continue;
      }
    }
    const c = pickAffinity();
    if (!c) break;
    take(c, "affinity", null);
  }
  return out;
}
