import { eq } from "drizzle-orm";
import { newsModel, type Database } from "@geodo/db";
import { NEWS_TOPICS, type NewsPreferences, type NewsTopic } from "@geodo/client";
import { SIM, clamp, decayBeta, emaAlpha, sim, updateBeta, updateCentroid, type BetaArm } from "./math.js";

export const MAX_CENTROIDS = 12;

export interface Centroid {
  v: number[];
  /** Accumulated (positive) reward mass; relative values give the weight w_k. */
  mass: number;
  /** Number of EMA updates received. */
  n: number;
  /** Set when seeded from a declared topic. */
  seed?: NewsTopic;
}

export interface ModelState {
  centroids: Centroid[];
  sources: Record<string, BetaArm>;
  topics: Record<string, BetaArm>;
  /** Topic prototype embeddings ("query: ..." phrases), computed once. */
  prototypes: Record<string, number[]>;
  prototypeModel?: string;
  /** ISO timestamp of the last weekly decay application. */
  decayedAt?: string;
}

export const DEFAULT_PREFS: NewsPreferences = { topics: [], variety: 0.3 };

export const emptyState = (): ModelState => ({ centroids: [], sources: {}, topics: {}, prototypes: {} });

/** Variety in [0,1] -> re-ranking weight lambda and exploration epsilon. */
export const lambdaFor = (variety: number) => 0.2 + 0.4 * clamp(variety, 0, 1);
export const epsilonFor = (variety: number) => 0.15 + 0.3 * clamp(variety, 0, 1);

const isTopic = (t: unknown): t is NewsTopic => typeof t === "string" && (NEWS_TOPICS as readonly string[]).includes(t);

export function sanitizePrefs(raw: unknown): NewsPreferences {
  const r = (raw ?? {}) as Partial<NewsPreferences>;
  const topics = Array.isArray(r.topics) ? [...new Set(r.topics.filter(isTopic))] : [];
  const variety = typeof r.variety === "number" && Number.isFinite(r.variety) ? clamp(r.variety, 0, 1) : DEFAULT_PREFS.variety;
  return { topics, variety };
}

export function sanitizeState(raw: unknown): ModelState {
  const r = (raw ?? {}) as Partial<ModelState>;
  return {
    centroids: Array.isArray(r.centroids) ? r.centroids : [],
    sources: r.sources && typeof r.sources === "object" ? r.sources : {},
    topics: r.topics && typeof r.topics === "object" ? r.topics : {},
    prototypes: r.prototypes && typeof r.prototypes === "object" ? r.prototypes : {},
    ...(r.prototypeModel ? { prototypeModel: r.prototypeModel } : {}),
    ...(r.decayedAt ? { decayedAt: r.decayedAt } : {}),
  };
}

export const armOf = (map: Record<string, BetaArm>, key: string): BetaArm => map[key] ?? { a: 1, b: 1 };

/** Applies weekly gamma decay to every Beta arm and centroid mass since the last decay. */
export function applyDecay(state: ModelState, now: Date): ModelState {
  const last = state.decayedAt ? new Date(state.decayedAt) : now;
  const weeks = (now.getTime() - last.getTime()) / (7 * 86_400_000);
  if (weeks < 1 / 7) return state.decayedAt ? state : { ...state, decayedAt: now.toISOString() };
  const decay = (m: Record<string, BetaArm>) => Object.fromEntries(Object.entries(m).map(([k, v]) => [k, decayBeta(v, weeks)]));
  const f = Math.pow(0.98, weeks);
  return {
    ...state,
    sources: decay(state.sources),
    topics: decay(state.topics),
    centroids: state.centroids.map((c) => ({ ...c, mass: Math.max(0.05, c.mass * f) })),
    decayedAt: now.toISOString(),
  };
}

/**
 * Cold start: one centroid per declared topic (from its prototype embedding) and a weak
 * Beta(2,1) prior on the topic arm. Untouched seed centroids of undeclared topics are dropped.
 */
export function syncColdStart(state: ModelState, prefs: NewsPreferences): ModelState {
  const declared = new Set<string>(prefs.topics);
  let centroids = state.centroids.filter((c) => !(c.seed && c.n === 0 && !declared.has(c.seed)));
  const topics = { ...state.topics };
  for (const t of prefs.topics) {
    if (!topics[t]) topics[t] = { a: 2, b: 1 };
    const proto = state.prototypes[t];
    if (!proto || centroids.some((c) => c.seed === t) || centroids.length >= MAX_CENTROIDS) continue;
    centroids = [...centroids, { v: proto, mass: 1, n: 0, seed: t }];
  }
  return { ...state, centroids, topics };
}

export interface ItemContext {
  embedding: number[] | null;
  sourceId: string;
  topic: string | null;
}

/** Incremental model update for one reward. Pure. */
export function applySignal(state: ModelState, ctx: ItemContext, r: number): ModelState {
  if (r === 0) return state;
  let centroids = state.centroids;
  if (ctx.embedding) {
    const e = ctx.embedding;
    let best = -1;
    let bestCos = -1;
    centroids.forEach((c, i) => {
      const s = sim(c.v, e);
      if (s > bestCos) {
        bestCos = s;
        best = i;
      }
    });
    if (best >= 0 && bestCos >= SIM.newCluster) {
      const c = centroids[best]!;
      const updated: Centroid = {
        ...c,
        v: updateCentroid(c.v, e, r, emaAlpha(c.n)),
        n: c.n + 1,
        mass: Math.max(0.05, c.mass + r),
      };
      centroids = centroids.map((x, i) => (i === best ? updated : x));
    } else if (r > 0) {
      const fresh: Centroid = { v: e, mass: r, n: 1 };
      if (centroids.length < MAX_CENTROIDS) centroids = [...centroids, fresh];
      else {
        let weakest = 0;
        centroids.forEach((c, i) => {
          if (c.mass < centroids[weakest]!.mass) weakest = i;
        });
        centroids = centroids.map((x, i) => (i === weakest ? fresh : x));
      }
    }
  }
  return {
    ...state,
    centroids,
    sources: { ...state.sources, [ctx.sourceId]: updateBeta(armOf(state.sources, ctx.sourceId), r) },
    topics: ctx.topic ? { ...state.topics, [ctx.topic]: updateBeta(armOf(state.topics, ctx.topic), r) } : state.topics,
  };
}

/** Three impressions without an open: small negative on the source arm only. */
export function applyIgnoredImpressions(state: ModelState, sourceId: string): ModelState {
  return { ...state, sources: { ...state.sources, [sourceId]: updateBeta(armOf(state.sources, sourceId), -0.1) } };
}

export interface LoadedModel {
  prefs: NewsPreferences;
  state: ModelState;
}

export async function loadModel(db: Database, now = new Date()): Promise<LoadedModel> {
  const [row] = await db.select().from(newsModel).where(eq(newsModel.id, 1));
  const prefs = sanitizePrefs(row?.prefs);
  const state = syncColdStart(applyDecay(sanitizeState(row?.state), now), prefs);
  return { prefs, state };
}

export async function saveModel(db: Database, model: Partial<LoadedModel>): Promise<void> {
  const set: Record<string, unknown> = { updatedAt: new Date() };
  if (model.prefs) set.prefs = model.prefs;
  if (model.state) set.state = model.state;
  await db
    .insert(newsModel)
    .values({ id: 1, prefs: model.prefs ?? DEFAULT_PREFS, state: model.state ?? emptyState() })
    .onConflictDoUpdate({ target: newsModel.id, set });
}
