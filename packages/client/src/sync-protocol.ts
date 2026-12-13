/**
 * Geodo sync protocol v1 — shared contract between apps/api and apps/app.
 * Changing it requires maintainer sign-off.
 *
 * Model
 * - Every syncable record carries an `hlc` (hybrid logical clock string:
 *   `<15-digit ms>-<5-digit counter>-<deviceId>`), which sorts correctly as a
 *   plain string compare (byte order / COLLATE "C").
 * - Books, positions, annotations and settings: whole-record last-writer-wins
 *   by `hlc`. Deletions are tombstones (`deletedAt` set), never hard deletes.
 * - Events: append-only, idempotent insert by `id`; never updated or deleted.
 * - The server stamps every accepted write with a global monotonic sequence
 *   number. `cursor` is that number as a decimal string; pull returns records
 *   with sequence > cursor, oldest first.
 * - Book files are NOT part of /sync: they are uploaded/downloaded separately
 *   via /files/:sha256 (content-addressed). A book record may arrive before
 *   its file is available; clients download lazily on open.
 * - Device identity: the client generates its deviceId (uuid) locally and
 *   sends it on login; the server adopts it as devices.id.
 */

export const SYNC_PROTOCOL_VERSION = 1;

export type SyncBookFormat = "epub" | "mobi" | "azw3" | "fb2" | "cbz" | "pdf";

export interface SyncBook {
  id: string;
  sha256: string;
  title: string;
  author: string | null;
  language: string | null;
  format: SyncBookFormat;
  size: number;
  coverSha256: string | null;
  addedAt: string; // ISO 8601
  hlc: string;
  deletedAt: string | null;
}

/** One row per (bookId, deviceId): each device keeps its own last position. */
export interface SyncPosition {
  bookId: string;
  deviceId: string;
  cfi: string;
  progress: number; // 0..1
  snippet: string | null;
  chapter: string | null;
  hlc: string;
  updatedAt: string;
}

export interface SyncAnnotation {
  id: string;
  bookId: string;
  kind: "highlight" | "note";
  cfiRange: string;
  color: "yellow" | "teal" | "amber" | "coral";
  text: string;
  note: string | null;
  createdAt: string;
  hlc: string;
  deletedAt: string | null;
}

export interface SyncEvent {
  id: string;
  type: string;
  payload: Record<string, unknown>;
  at: number; // epoch ms
  deviceId: string;
  /** Withdrawn event (e.g. test data removed by the owner): clients delete their copy. Never re-created by a push. */
  deleted?: boolean;
}

/** User-level synced preferences (e.g. "gamification", "goals"). */
export interface SyncSetting {
  key: string;
  value: unknown;
  hlc: string;
}

/**
 * What the user wrote or said after reading/watching something. `crystal` is
 * filled once their AI assistant processed it (shape: Crystal in @geodo/core,
 * kept as unknown here so the client package has no dependency on core).
 */
export interface SyncReflection {
  id: string;
  sourceType: "book" | "article" | "video" | "other";
  sourceId: string | null;
  sourceTitle: string;
  prompt: "recall" | "feynman" | "free";
  text: string;
  inputMode: "text" | "voice";
  audioSeconds: number | null;
  createdAt: string;
  status: "pending" | "crystallized";
  crystal: unknown | null;
  crystallizedAt: string | null;
  hlc: string;
  deletedAt: string | null;
}

/** Spaced-repetition card. `fsrs` is a serialized ts-fsrs Card (dates as ISO strings). */
export interface SyncCard {
  id: string;
  reflectionId: string | null;
  front: string;
  back: string;
  fsrs: Record<string, unknown>;
  due: string;
  createdAt: string;
  hlc: string;
  deletedAt: string | null;
}

export interface SyncChanges {
  books?: SyncBook[];
  positions?: SyncPosition[];
  annotations?: SyncAnnotation[];
  events?: SyncEvent[];
  settings?: SyncSetting[];
  /** Added in protocol 1.1 (additive; old servers ignore unknown keys). */
  reflections?: SyncReflection[];
  cards?: SyncCard[];
}

/** POST /sync — push local changes and pull remote ones in one round trip. */
export interface SyncRequest {
  protocol: typeof SYNC_PROTOCOL_VERSION;
  deviceId: string;
  /** Last cursor received from the server, or null for a full pull. */
  cursor: string | null;
  changes: SyncChanges;
  /** Max records to return across all entities (server may cap, default 500). */
  limit?: number;
}

export interface SyncResponse {
  /** Pushed records the server stored (their hlc won or they were new). */
  accepted: number;
  /**
   * Pushed records that lost LWW: the server's current version is included in
   * `changes` so the client can overwrite its local copy.
   */
  superseded: number;
  /** Records with sequence > request.cursor (including echoes of this push). */
  changes: SyncChanges;
  cursor: string;
  /** True when more records remain; the client should call again immediately. */
  hasMore: boolean;
  /** Server time (ISO) — informative, for clock-skew warnings. */
  serverTime: string;
}
