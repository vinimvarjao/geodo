/** Pure math helpers for the ranking pipeline (no I/O). */

export type Rng = () => number;

/** Deterministic PRNG (mulberry32). */
export function mulberry32(seed: number): Rng {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function dot(a: ArrayLike<number>, b: ArrayLike<number>): number {
  let s = 0;
  const n = Math.min(a.length, b.length);
  for (let i = 0; i < n; i++) s += a[i]! * b[i]!;
  return s;
}

export function normalize(v: ArrayLike<number>): number[] {
  let n = 0;
  for (let i = 0; i < v.length; i++) n += v[i]! * v[i]!;
  n = Math.sqrt(n);
  const out = new Array<number>(v.length);
  for (let i = 0; i < v.length; i++) out[i] = n > 0 ? v[i]! / n : 0;
  return out;
}

export function cosine(a: ArrayLike<number>, b: ArrayLike<number>): number {
  let d = 0;
  let na = 0;
  let nb = 0;
  const n = Math.min(a.length, b.length);
  for (let i = 0; i < n; i++) {
    d += a[i]! * b[i]!;
    na += a[i]! * a[i]!;
    nb += b[i]! * b[i]!;
  }
  return na > 0 && nb > 0 ? d / Math.sqrt(na * nb) : 0;
}

export const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));

/**
 * multilingual-e5 cosines are compressed (unrelated texts score ~0.85-0.88, the same story ~0.93+),
 * so thresholds and MMR work on a rescaled similarity: sim = clamp((cos - 0.8) / 0.2, 0, 1).
 */
export const E5_FLOOR = 0.8;
export const simFromCos = (cos: number) => clamp((cos - E5_FLOOR) / (1 - E5_FLOOR), 0, 1);
export const sim = (a: ArrayLike<number>, b: ArrayLike<number>) => simFromCos(cosine(a, b));

/** Similarity thresholds in sim-space (raw cosine equivalents in parentheses). */
export const SIM = {
  /** Same event across sources (cos >= 0.92). */
  event: 0.6,
  /** Related enough to be a re-framing of the same story (cos >= 0.88). */
  lens: 0.4,
  /** Farther than this from every centroid opens a new interest cluster (cos < 0.86). */
  newCluster: 0.3,
  /** Item outside a user's main clusters (serendipity). */
  outside: 0.3,
} as const;

export function softmax(xs: number[], temperature = 1): number[] {
  if (xs.length === 0) return [];
  const m = Math.max(...xs);
  const e = xs.map((x) => Math.exp((x - m) / temperature));
  const s = e.reduce((a, b) => a + b, 0);
  return e.map((x) => x / s);
}

function gaussian(rng: Rng): number {
  const u = Math.max(rng(), 1e-12);
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * rng());
}

/** Gamma(k, 1) sample (Marsaglia-Tsang). */
export function sampleGamma(rng: Rng, k: number): number {
  if (k < 1) return sampleGamma(rng, k + 1) * Math.pow(Math.max(rng(), 1e-12), 1 / k);
  const d = k - 1 / 3;
  const c = 1 / Math.sqrt(9 * d);
  for (;;) {
    let x: number;
    let v: number;
    do {
      x = gaussian(rng);
      v = 1 + c * x;
    } while (v <= 0);
    v = v * v * v;
    const u = rng();
    if (u < 1 - 0.0331 * x ** 4 || Math.log(Math.max(u, 1e-12)) < 0.5 * x * x + d * (1 - v + Math.log(v))) return d * v;
  }
}

export function sampleBeta(rng: Rng, a: number, b: number): number {
  const x = sampleGamma(rng, Math.max(a, 1e-3));
  const y = sampleGamma(rng, Math.max(b, 1e-3));
  return x + y > 0 ? x / (x + y) : 0.5;
}

export interface BetaArm {
  a: number;
  b: number;
}

export const betaMean = (arm: BetaArm) => arm.a / (arm.a + arm.b);

/** Conjugate-style update: positive reward adds to alpha, negative to beta. */
export function updateBeta(arm: BetaArm, r: number, scale = 1): BetaArm {
  const x = clamp(r, -1, 1) * scale;
  return x >= 0 ? { a: arm.a + x, b: arm.b } : { a: arm.a, b: arm.b - x };
}

export const WEEKLY_DECAY = 0.98;

/** Decays toward the Beta(1,1) prior: gamma^weeks applied to the excess evidence. */
export function decayBeta(arm: BetaArm, weeks: number, gamma = WEEKLY_DECAY): BetaArm {
  const f = Math.pow(gamma, Math.max(0, weeks));
  return { a: 1 + (arm.a - 1) * f, b: 1 + (arm.b - 1) * f };
}

/** EMA rate for the n-th update of a centroid: 0.1 early, converging to 0.05. */
export function emaAlpha(n: number): number {
  return 0.05 + 0.05 * Math.exp(-n / 10);
}

/** c <- normalize((1 - alpha) c + alpha r e). */
export function updateCentroid(c: number[], e: number[], r: number, alpha: number): number[] {
  const out = new Array<number>(c.length);
  for (let i = 0; i < c.length; i++) out[i] = (1 - alpha) * c[i]! + alpha * r * e[i]!;
  return normalize(out);
}

export function entropy(counts: number[]): number {
  const total = counts.reduce((a, b) => a + b, 0);
  if (total <= 0) return 0;
  let h = 0;
  for (const c of counts) if (c > 0) h -= (c / total) * Math.log(c / total);
  return h;
}

/** Shannon entropy normalized to [0,1] by log(categories). */
export function normalizedEntropy(counts: number[], categories: number): number {
  if (categories <= 1) return 0;
  return clamp(entropy(counts) / Math.log(categories), 0, 1);
}

export function klDivergence(p: number[], q: number[]): number {
  let s = 0;
  for (let i = 0; i < p.length; i++) if (p[i]! > 0) s += p[i]! * Math.log(p[i]! / Math.max(q[i]!, 1e-12));
  return s;
}

export const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);
export function std(xs: number[]): number {
  if (xs.length < 2) return 0;
  const m = mean(xs);
  return Math.sqrt(mean(xs.map((x) => (x - m) ** 2)));
}

/** Estimated reading time in seconds (230 wpm; 180 s when unknown; at least 20 s). */
export function estimatedReadSeconds(wordCount: number | null): number {
  if (!wordCount || wordCount <= 0) return 180;
  return Math.max(20, (wordCount / 230) * 60);
}

export type SignalKind = "impression" | "open" | "read" | "watch" | "save" | "dismiss" | "less_like_this" | "crystallized";

/** Signal -> reward in [-1, 1]. Impressions carry no direct reward. */
export function signalReward(type: SignalKind, value: number | undefined, wordCount: number | null): number {
  switch (type) {
    case "impression":
      return 0;
    case "open":
      return 0.2;
    case "read": {
      const est = estimatedReadSeconds(wordCount);
      const eff = Math.min(Math.max(value ?? 0, 0), est);
      const full = Math.min(est, 60);
      return eff < 10 ? 0 : 0.8 * clamp(eff / full, 0, 1);
    }
    case "watch": {
      const f = clamp(value ?? 0, 0, 1);
      return f >= 0.5 ? 0.6 : 0.6 * f;
    }
    case "save":
      // value 0 = unsave: no reward either way.
      return value === 0 ? 0 : 0.8;
    case "crystallized":
      return 1;
    case "dismiss":
      return -0.5;
    case "less_like_this":
      return -1;
  }
}

/** Counts -> probability vector (optional additive smoothing). */
export function toDistribution(counts: number[], smoothing = 0): number[] {
  const t = counts.reduce((a, b) => a + b, 0) + smoothing * counts.length;
  return counts.map((c) => (t > 0 ? (c + smoothing) / t : 1 / counts.length));
}

/**
 * Bubble index in [0,1] (higher = tighter bubble).
 *   lowEntropy = 1 - (topicEntropy + sourceEntropy) / 2
 *   gap        = min(1, |biasMean - availableBiasMean| / 0.6)
 *   lowSpread  = 1 - min(1, biasStd / 0.5)
 *   index      = 0.5 lowEntropy + 0.3 gap + 0.2 lowSpread
 * When lean data is missing the index is lowEntropy alone.
 */
export function bubbleIndex(p: {
  topicEntropy: number;
  sourceEntropy: number;
  biasMean: number | null;
  biasStd: number | null;
  availableBiasMean: number | null;
}): number {
  const lowEntropy = 1 - (p.topicEntropy + p.sourceEntropy) / 2;
  if (p.biasMean === null || p.biasStd === null || p.availableBiasMean === null) return clamp(lowEntropy, 0, 1);
  const gap = Math.min(1, Math.abs(p.biasMean - p.availableBiasMean) / 0.6);
  const lowSpread = 1 - Math.min(1, p.biasStd / 0.5);
  return clamp(0.5 * lowEntropy + 0.3 * gap + 0.2 * lowSpread, 0, 1);
}
