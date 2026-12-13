import type { BookFormat, HighlightColor } from "@geodo/reader";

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
}

export interface EventRow {
  id: string;
  type: string;
  payload: Record<string, unknown>;
  at: number;
  deviceId: string;
}
