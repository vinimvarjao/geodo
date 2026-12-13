import type { HighlightColor } from "@geodo/reader";
import { db } from "./db";
import * as hlc from "./hlc";
import type { Annotation } from "./types";

export async function addAnnotation(
  input: { bookId: string; cfiRange: string; text: string; color: HighlightColor; note?: string },
): Promise<Annotation> {
  const nowMs = Date.now();
  const note = input.note?.trim() || undefined;
  const annotation: Annotation = {
    id: crypto.randomUUID(),
    bookId: input.bookId,
    kind: note ? "note" : "highlight",
    cfiRange: input.cfiRange,
    color: input.color,
    text: input.text,
    note,
    hlc: hlc.now(),
    createdAt: nowMs,
    updatedAt: nowMs,
    dirty: 1,
  };
  await db.annotations.add(annotation);
  return annotation;
}

export async function updateAnnotation(
  id: string,
  patch: { color?: HighlightColor; note?: string },
): Promise<void> {
  const note = patch.note === undefined ? undefined : patch.note.trim() || undefined;
  const changes: Partial<Annotation> = { updatedAt: Date.now(), hlc: hlc.now(), dirty: 1 };
  if (patch.color) changes.color = patch.color;
  if (patch.note !== undefined) {
    changes.note = note;
    changes.kind = note ? "note" : "highlight";
  }
  await db.annotations.update(id, changes);
}

export async function deleteAnnotation(id: string): Promise<void> {
  const nowMs = Date.now();
  await db.annotations.update(id, { deletedAt: nowMs, updatedAt: nowMs, hlc: hlc.now(), dirty: 1 });
}

export async function listAnnotations(bookId: string): Promise<Annotation[]> {
  const rows = await db.annotations.where("bookId").equals(bookId).toArray();
  return rows.filter((a) => !a.deletedAt).sort((a, b) => a.createdAt - b.createdAt);
}
