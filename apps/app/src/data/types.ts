import type { BookFormat, HighlightColor } from "@geodo/reader";

/** 1 = has local changes not yet acknowledged by the server. */
export type Dirty = 0 | 1;

export interface Book {
  id: string;
  sha256: string;
  title: string;
  author?: string;
  language?: string;
  format: BookFormat;
  size: number;
  cover?: Blob;
  addedAt: number;
  updatedAt: number;
  lastOpenedAt?: number;
  hlc: string;
  deletedAt?: number;
  syncState: "local" | "uploaded";
  /** Server-side cover hash once the cover has been uploaded or received. */
  coverSha256?: string;
  dirty?: Dirty;
}

export interface FileRow {
  sha256: string;
  blob: Blob;
}

export interface Position {
  bookId: string;
  deviceId: string;
  cfi: string;
  progress: number;
  snippet: string;
  chapter: string;
  hlc: string;
  updatedAt: number;
  dirty?: Dirty;
}

export interface Annotation {
  id: string;
  bookId: string;
  kind: "highlight" | "note";
  cfiRange: string;
  color: HighlightColor;
  text: string;
  note?: string;
  hlc: string;
  createdAt: number;
  updatedAt: number;
  deletedAt?: number;
  dirty?: Dirty;
}

export interface EventRow {
  id: string;
  type: string;
  payload: Record<string, unknown>;
  at: number;
  deviceId: string;
  dirty?: Dirty;
}

export interface SettingRow {
  key: string;
  value: unknown;
  hlc: string;
  dirty?: Dirty;
}

export interface MetaRow {
  key: string;
  value: unknown;
}

/** Spaced-repetition card. `fsrs` is a serialized ts-fsrs Card (dates as ISO strings). */
export interface CardRow {
  id: string;
  reflectionId: string | null;
  front: string;
  back: string;
  fsrs: Record<string, unknown>;
  /** Epoch ms of the next review, indexed for the due query. */
  due: number;
  createdAt: number;
  hlc: string;
  deletedAt?: number;
  dirty?: Dirty;
}
