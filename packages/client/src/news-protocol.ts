/**
 * News & video protocol (M5). Server-side ranking; the app only renders and
 * sends signals. All routes require the owner's session token.
 */

/** Fixed topic taxonomy (keys are stable; labels live in @geodo/i18n `news.topics.*`). */
export const NEWS_TOPICS = [
  "politics",
  "economy",
  "world",
  "science",
  "technology",
  "health",
  "culture",
  "sports",
  "education",
  "environment",
  "business",
  "opinion",
] as const;
export type NewsTopic = (typeof NEWS_TOPICS)[number];

export type NewsSourceKind = "rss" | "youtube";
export type NewsItemKind = "article" | "video";

export interface NewsSource {
  id: string;
  kind: NewsSourceKind;
  name: string;
  feedUrl: string;
  siteUrl: string | null;
  lang: string | null;
  /** Editorial lean estimate in [-1, +1] (left … right); null = unknown/non-political. */
  bias: number | null;
  biasNote: string | null;
  topics: NewsTopic[];
  paywall: boolean;
  enabled: boolean;
  catalogKey: string | null;
  lastFetchedAt: string | null;
  lastError: string | null;
  itemCount: number;
}

/**
 * POST /news/sources. `url` may be a feed URL, a site URL (feed autodiscovery),
 * a YouTube channel URL / @handle / channel id, or `catalogKey` from the catalog.
 */
export interface NewsSourceInput {
  kind?: NewsSourceKind;
  url?: string;
  catalogKey?: string;
  name?: string;
  bias?: number | null;
  biasNote?: string | null;
  topics?: NewsTopic[];
  enabled?: boolean;
}

export type NewsSourcePatch = Partial<Pick<NewsSource, "name" | "bias" | "biasNote" | "topics" | "enabled" | "paywall">>;

/** Seed catalog entry (GET /news/catalog): curated portals across the spectrum + channels. */
export interface NewsCatalogEntry {
  key: string;
  kind: NewsSourceKind;
  name: string;
  siteUrl: string;
  lang: string;
  country: string;
  bias: number | null;
  biasNote: string;
  topics: NewsTopic[];
  paywall: boolean;
  added: boolean;
}

export interface NewsItem {
  id: string;
  kind: NewsItemKind;
  sourceId: string;
  sourceName: string;
  sourceBias: number | null;
  url: string;
  title: string;
  summary: string | null;
  author: string | null;
  imageUrl: string | null;
  lang: string | null;
  publishedAt: string;
  topic: NewsTopic | null;
  /** True when full text (article) or transcript (video) is available. */
  hasContent: boolean;
  wordCount: number | null;
  videoId: string | null;
  durationSeconds: number | null;
  saved: boolean;
}

/** GET /news/items/:id */
export interface NewsItemFull extends NewsItem {
  /** Sanitized HTML, safe to render (still render inside an isolated container). */
  contentHtml: string | null;
  transcript: string | null;
  paywall: boolean;
}

/** Why an entry is in the feed (shown to the user: transparency). */
export type FeedSlot = "affinity" | "serendipity" | "other_lens" | "wildcard";

export interface FeedEntry {
  item: NewsItem;
  slot: FeedSlot;
  /** other_lens: the item (already read/shown) whose story this one reframes. */
  pairedWith: { id: string; title: string; sourceName: string } | null;
}

/** GET /news/feed?kind=article|video&limit=20&cursor=… */
export interface FeedResponse {
  entries: FeedEntry[];
  /** Opaque; pass back for the next page (same ranking snapshot). */
  cursor: string | null;
  generatedAt: string;
}

export type NewsSignalType =
  | "impression"
  | "open"
  | "read" // value = seconds of active reading
  | "watch" // value = fraction watched 0..1
  | "save"
  | "dismiss"
  | "less_like_this"
  | "crystallized";

export interface NewsSignal {
  itemId: string;
  type: NewsSignalType;
  value?: number;
  at: string;
}

/** GET/PUT /news/preferences */
export interface NewsPreferences {
  /** Declared interests used for cold start. */
  topics: NewsTopic[];
  /** 0 = mostly affinity … 1 = maximum variety (maps to λ/ε of the re-ranker). */
  variety: number;
}

/** GET /news/bubble?days=28 — reading-diet report. */
export interface BubbleReport {
  windowDays: number;
  itemsConsumed: number;
  topics: { topic: NewsTopic; share: number }[];
  sources: { sourceId: string; name: string; share: number; bias: number | null }[];
  /** Mean/std of the lean of what you consumed vs. what your sources offer. */
  biasMean: number | null;
  biasStd: number | null;
  availableBiasMean: number | null;
  topicEntropy: number;
  sourceEntropy: number;
  /** 0 = varied diet … 1 = tight bubble. */
  bubbleIndex: number;
  alert: boolean;
}
