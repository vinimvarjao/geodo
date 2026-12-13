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
  check,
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
