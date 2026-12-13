import { and, eq, gte } from "drizzle-orm";
import { newsItems, newsSources, type Database } from "@geodo/db";
import { NEWS_TOPICS, type BubbleReport, type NewsTopic } from "@geodo/client";
import { consumedItems } from "./feed.js";
import { bubbleIndex, mean, normalizedEntropy, std } from "./math.js";

export const BUBBLE_ALERT = 0.6;

export async function buildBubbleReport(db: Database, days: number, now = new Date()): Promise<BubbleReport> {
  const since = new Date(now.getTime() - days * 86_400_000);
  const consumed = await consumedItems(db, since);

  const topicCounts = new Map<NewsTopic, number>();
  const sourceCounts = new Map<string, { name: string; bias: number | null; n: number }>();
  const biases: number[] = [];
  for (const c of consumed) {
    const t = c.item.topic as NewsTopic | null;
    if (t) topicCounts.set(t, (topicCounts.get(t) ?? 0) + 1);
    const s = sourceCounts.get(c.source.id) ?? { name: c.source.name, bias: c.source.bias, n: 0 };
    s.n++;
    sourceCounts.set(c.source.id, s);
    if (c.source.bias !== null) biases.push(c.source.bias);
  }

  const offered = await db
    .select({ bias: newsSources.bias, sourceId: newsSources.id })
    .from(newsItems)
    .innerJoin(newsSources, eq(newsItems.sourceId, newsSources.id))
    .where(and(eq(newsSources.enabled, true), gte(newsItems.publishedAt, since)));
  const availableBiases = offered.flatMap((o) => (o.bias === null ? [] : [o.bias]));
  const enabledSources = new Set(offered.map((o) => o.sourceId));
  for (const id of sourceCounts.keys()) enabledSources.add(id);

  const n = consumed.length;
  const topicEntropy = normalizedEntropy([...topicCounts.values()], NEWS_TOPICS.length);
  const sourceEntropy = normalizedEntropy([...sourceCounts.values()].map((s) => s.n), enabledSources.size);
  const biasMean = biases.length ? mean(biases) : null;
  const biasStd = biases.length ? std(biases) : null;
  const availableBiasMean = availableBiases.length ? mean(availableBiases) : null;
  const index =
    n === 0 ? 0 : bubbleIndex({ topicEntropy, sourceEntropy, biasMean, biasStd, availableBiasMean });

  return {
    windowDays: days,
    itemsConsumed: n,
    topics: [...topicCounts.entries()].map(([topic, c]) => ({ topic, share: c / n })).sort((a, b) => b.share - a.share),
    sources: [...sourceCounts.entries()]
      .map(([sourceId, s]) => ({ sourceId, name: s.name, share: s.n / n, bias: s.bias }))
      .sort((a, b) => b.share - a.share),
    biasMean,
    biasStd,
    availableBiasMean,
    topicEntropy,
    sourceEntropy,
    bubbleIndex: index,
    alert: index > BUBBLE_ALERT,
  };
}
