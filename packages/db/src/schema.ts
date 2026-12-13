import { sql } from "drizzle-orm";
import {
  doublePrecision,
  index,
  jsonb,
  pgEnum,
  pgSequence,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  bigint,
  integer,
  boolean,
  check,
  vector,
  real,
} from "drizzle-orm/pg-core";

export const bookFormat = pgEnum("book_format", ["epub", "mobi", "azw3", "fb2", "cbz", "pdf"]);
export const annotationKind = pgEnum("annotation_kind", ["highlight", "note"]);

export const syncSeq = pgSequence("sync_seq");

const seqColumn = () =>
  bigint("seq", { mode: "number" })
    .notNull()
    .default(sql`nextval('sync_seq')`);

const timestamps = {
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
};

export const users = pgTable(
  "users",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    email: text("email").notNull(),
    passwordHash: text("password_hash"),
    displayName: text("display_name"),
    locale: text("locale").notNull().default("en"),
    ...timestamps,
  },
  (t) => [uniqueIndex("users_email_unique").on(t.email)],
);

export const devices = pgTable("devices", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: uuid("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  platform: text("platform").notNull(),
  lastSeenAt: timestamp("last_seen_at", { withTimezone: true }),
  createdAt: timestamps.createdAt,
});

export const sessions = pgTable(
  "sessions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    deviceId: uuid("device_id")
      .notNull()
      .references(() => devices.id, { onDelete: "cascade" }),
    tokenHash: text("token_hash").notNull(),
    createdAt: timestamps.createdAt,
    lastUsedAt: timestamp("last_used_at", { withTimezone: true }),
  },
  (t) => [uniqueIndex("sessions_token_hash_unique").on(t.tokenHash)],
);

export const books = pgTable(
  "books",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    sha256: text("sha256").notNull(),
    title: text("title").notNull(),
    author: text("author"),
    language: text("language"),
    coverSha256: text("cover_sha256"),
    hlc: text("hlc").notNull().default(""),
    format: bookFormat("format").notNull(),
    size: bigint("size", { mode: "number" }).notNull(),
    storageKey: text("storage_key").notNull(),
    addedAt: timestamp("added_at", { withTimezone: true }).notNull().defaultNow(),
    seq: seqColumn(),
    ...timestamps,
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
  },
  (t) => [uniqueIndex("books_sha256_unique").on(t.sha256), index("books_updated_at_idx").on(t.updatedAt), index("books_seq_idx").on(t.seq)],
);

export const readingPositions = pgTable(
  "reading_positions",
  {
    bookId: uuid("book_id")
      .notNull()
      .references(() => books.id, { onDelete: "cascade" }),
    deviceId: uuid("device_id")
      .notNull()
      .references(() => devices.id, { onDelete: "cascade" }),
    cfi: text("cfi").notNull(),
    progress: doublePrecision("progress").notNull(),
    textSnippet: text("text_snippet"),
    chapter: text("chapter"),
    hlc: text("hlc").notNull(),
    seq: seqColumn(),
    updatedAt: timestamps.updatedAt,
  },
  (t) => [
    primaryKey({ columns: [t.bookId, t.deviceId] }),
    check("reading_positions_progress_range", sql`${t.progress} >= 0 AND ${t.progress} <= 1`),
    index("reading_positions_hlc_idx").on(t.hlc),
    index("reading_positions_seq_idx").on(t.seq),
  ],
);

export const annotations = pgTable(
  "annotations",
  {
    id: uuid("id").primaryKey(),
    bookId: uuid("book_id")
      .notNull()
      .references(() => books.id, { onDelete: "cascade" }),
    kind: annotationKind("kind").notNull(),
    cfiRange: text("cfi_range").notNull(),
    text: text("text").notNull(),
    note: text("note"),
    color: text("color").notNull().default("yellow"),
    hlc: text("hlc").notNull(),
    seq: seqColumn(),
    ...timestamps,
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
  },
  (t) => [index("annotations_book_idx").on(t.bookId), index("annotations_hlc_idx").on(t.hlc), index("annotations_seq_idx").on(t.seq)],
);

export const events = pgTable(
  "events",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    type: text("type").notNull(),
    payload: jsonb("payload").$type<Record<string, unknown>>().notNull().default({}),
    occurredAt: timestamp("occurred_at", { withTimezone: true }).notNull(),
    deviceId: uuid("device_id").references(() => devices.id, { onDelete: "set null" }),
    /** Redaction tombstone: the event is withdrawn everywhere (payload is cleared). */
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
    seq: seqColumn(),
  },
  (t) => [index("events_occurred_at_idx").on(t.occurredAt), index("events_type_idx").on(t.type), index("events_seq_idx").on(t.seq)],
);

export const settings = pgTable(
  "settings",
  {
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    key: text("key").notNull(),
    value: jsonb("value").$type<unknown>().notNull(),
    hlc: text("hlc").notNull(),
    seq: seqColumn(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.key] }), index("settings_seq_idx").on(t.seq)],
);

export const reflections = pgTable(
  "reflections",
  {
    id: uuid("id").primaryKey(),
    sourceType: text("source_type").notNull(),
    sourceId: uuid("source_id"),
    sourceTitle: text("source_title").notNull(),
    prompt: text("prompt").notNull(),
    text: text("text").notNull(),
    inputMode: text("input_mode").notNull().default("text"),
    audioSeconds: integer("audio_seconds"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    status: text("status").notNull().default("pending"),
    crystal: jsonb("crystal").$type<unknown>(),
    crystallizedAt: timestamp("crystallized_at", { withTimezone: true }),
    hlc: text("hlc").notNull(),
    seq: seqColumn(),
    updatedAt: timestamps.updatedAt,
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
  },
  (t) => [
    index("reflections_seq_idx").on(t.seq),
    index("reflections_status_idx").on(t.status),
    index("reflections_source_idx").on(t.sourceId),
  ],
);

export const cards = pgTable(
  "cards",
  {
    id: uuid("id").primaryKey(),
    reflectionId: uuid("reflection_id"),
    front: text("front").notNull(),
    back: text("back").notNull(),
    fsrs: jsonb("fsrs").$type<Record<string, unknown>>().notNull(),
    due: timestamp("due", { withTimezone: true }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    hlc: text("hlc").notNull(),
    seq: seqColumn(),
    updatedAt: timestamps.updatedAt,
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
  },
  (t) => [index("cards_seq_idx").on(t.seq), index("cards_reflection_idx").on(t.reflectionId)],
);

export const oauthClients = pgTable("oauth_clients", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  redirectUris: jsonb("redirect_uris").$type<string[]>().notNull(),
  secretHash: text("secret_hash"),
  createdAt: timestamps.createdAt,
});

export const oauthCodes = pgTable("oauth_codes", {
  codeHash: text("code_hash").primaryKey(),
  clientId: text("client_id")
    .notNull()
    .references(() => oauthClients.id, { onDelete: "cascade" }),
  userId: uuid("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  redirectUri: text("redirect_uri").notNull(),
  codeChallenge: text("code_challenge").notNull(),
  scope: text("scope").notNull(),
  resource: text("resource"),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  used: boolean("used").notNull().default(false),
});

export const oauthTokens = pgTable(
  "oauth_tokens",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    familyId: uuid("family_id").notNull(),
    clientId: text("client_id")
      .notNull()
      .references(() => oauthClients.id, { onDelete: "cascade" }),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    accessHash: text("access_hash").notNull(),
    refreshHash: text("refresh_hash").notNull(),
    scope: text("scope").notNull(),
    resource: text("resource"),
    accessExpiresAt: timestamp("access_expires_at", { withTimezone: true }).notNull(),
    refreshExpiresAt: timestamp("refresh_expires_at", { withTimezone: true }).notNull(),
    revoked: boolean("revoked").notNull().default(false),
    createdAt: timestamps.createdAt,
  },
  (t) => [
    uniqueIndex("oauth_tokens_access_unique").on(t.accessHash),
    uniqueIndex("oauth_tokens_refresh_unique").on(t.refreshHash),
    index("oauth_tokens_family_idx").on(t.familyId),
  ],
);

/* ---------------------------------------------------------------------------
 * News & video (M5). Single-owner instance: rows belong to the instance owner.
 * Ingestion (apps/api/src/news/ingest) writes sources/items; ranking
 * (apps/api/src/news/rank) fills embeddings/topics and owns news_model.
 * ------------------------------------------------------------------------- */

export const newsSourceKind = pgEnum("news_source_kind", ["rss", "youtube"]);
export const newsItemKind = pgEnum("news_item_kind", ["article", "video"]);

export const newsSources = pgTable(
  "news_sources",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    kind: newsSourceKind("kind").notNull(),
    /** Feed URL actually fetched (RSS/Atom, RSSHub route or YouTube channel feed). */
    feedUrl: text("feed_url").notNull(),
    siteUrl: text("site_url"),
    name: text("name").notNull(),
    lang: text("lang"),
    /** Editorial lean estimate in [-1, +1] (left … right); null = unknown/non-political. */
    bias: real("bias"),
    biasNote: text("bias_note"),
    topics: jsonb("topics").$type<string[]>().notNull().default(sql`'[]'::jsonb`),
    paywall: boolean("paywall").notNull().default(false),
    enabled: boolean("enabled").notNull().default(true),
    /** Key in the seed catalog when added from it. */
    catalogKey: text("catalog_key"),
    lastFetchedAt: timestamp("last_fetched_at", { withTimezone: true }),
    lastError: text("last_error"),
    etag: text("etag"),
    lastModified: text("last_modified"),
    ...timestamps,
  },
  (t) => [uniqueIndex("news_sources_feed_unique").on(t.feedUrl)],
);

export const newsItems = pgTable(
  "news_items",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    sourceId: uuid("source_id")
      .notNull()
      .references(() => newsSources.id, { onDelete: "cascade" }),
    kind: newsItemKind("kind").notNull(),
    /** Canonical URL (tracking params stripped); unique per instance. */
    url: text("url").notNull(),
    guid: text("guid"),
    title: text("title").notNull(),
    summary: text("summary"),
    author: text("author"),
    imageUrl: text("image_url"),
    lang: text("lang"),
    publishedAt: timestamp("published_at", { withTimezone: true }).notNull(),
    /** Sanitized article HTML (Readability + DOMPurify); null if not extracted/paywalled. */
    contentHtml: text("content_html"),
    contentText: text("content_text"),
    wordCount: integer("word_count"),
    videoId: text("video_id"),
    durationSeconds: integer("duration_seconds"),
    transcript: text("transcript"),
    extractStatus: text("extract_status").notNull().default("pending"), // pending | ok | failed | skipped
    /** Filled by ranking: multilingual-e5-small, normalized. */
    embedding: vector("embedding", { dimensions: 384 }),
    /** Filled by ranking: topic key from the fixed taxonomy (NEWS_TOPICS). */
    topic: text("topic"),
    /** Filled by ranking: event cluster id (same story across sources). */
    eventId: text("event_id"),
    ...timestamps,
  },
  (t) => [
    uniqueIndex("news_items_url_unique").on(t.url),
    index("news_items_published_idx").on(t.publishedAt),
    index("news_items_source_idx").on(t.sourceId),
  ],
);

export const newsSignalType = pgEnum("news_signal_type", [
  "impression",
  "open",
  "read",
  "watch",
  "save",
  "dismiss",
  "less_like_this",
  "crystallized",
]);

export const newsSignals = pgTable(
  "news_signals",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    itemId: uuid("item_id")
      .notNull()
      .references(() => newsItems.id, { onDelete: "cascade" }),
    type: newsSignalType("type").notNull(),
    value: doublePrecision("value"),
    at: timestamp("at", { withTimezone: true }).notNull(),
    createdAt: timestamps.createdAt,
  },
  (t) => [index("news_signals_item_idx").on(t.itemId), index("news_signals_at_idx").on(t.at)],
);

/** Saved items (read later). */
export const newsSaved = pgTable("news_saved", {
  itemId: uuid("item_id")
    .primaryKey()
    .references(() => newsItems.id, { onDelete: "cascade" }),
  savedAt: timestamp("saved_at", { withTimezone: true }).notNull().defaultNow(),
});

/** Ranking model state + user preferences, single row (id = 1). Owned by ranking. */
export const newsModel = pgTable("news_model", {
  id: integer("id").primaryKey().default(1),
  prefs: jsonb("prefs").notNull().default(sql`'{}'::jsonb`),
  state: jsonb("state").notNull().default(sql`'{}'::jsonb`),
  updatedAt: timestamps.updatedAt,
});
