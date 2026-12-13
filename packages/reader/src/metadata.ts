import type { BookFormat, BookMeta } from "./types";

/** Detects the format from magic bytes, falling back to the file name. */
export async function detectFormat(_file: Blob, _filename?: string): Promise<BookFormat> {
  throw new Error("not implemented");
}

/** Extracts title, author, language and cover without rendering the book. */
export async function readMetadata(_file: Blob, _filename?: string): Promise<BookMeta> {
  throw new Error("not implemented");
}
