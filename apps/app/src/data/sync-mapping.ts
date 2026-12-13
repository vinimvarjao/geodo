import type { SyncAnnotation, SyncCard, SyncBook, SyncEvent, SyncPosition, SyncReflection, SyncSetting } from "@geodo/client";
import { parseHlc } from "./hlc";
import { deserializeFsrs } from "./fsrs-codec";
import { crystalFromUnknown, type Reflection } from "./reflections";
import type { Annotation, Book, CardRow, EventRow, Position, SettingRow } from "./types";

const iso = (ms: number): string => new Date(ms).toISOString();
const ms = (value: string): number => {
  const parsed = Date.parse(value);
  return Number.isNaN(parsed) ? 0 : parsed;
};
const hlcMs = (hlc: string, fallback: string): number => parseHlc(hlc)?.ms ?? ms(fallback);

export function bookToSync(b: Book): SyncBook {
  return {
    id: b.id,
    sha256: b.sha256,
    title: b.title,
    author: b.author ?? null,
    language: b.language ?? null,
    format: b.format,
    size: b.size,
    coverSha256: b.coverSha256 ?? null,
    addedAt: iso(b.addedAt),
    hlc: b.hlc,
    deletedAt: b.deletedAt === undefined ? null : iso(b.deletedAt),
  };
}

/** Merges a remote book into the local row, keeping device-local fields (cover blob, last opened). */
export function bookFromSync(r: SyncBook, local?: Book): Book {
  return {
    ...local,
    id: r.id,
    sha256: r.sha256,
    title: r.title,
    author: r.author ?? undefined,
    language: r.language ?? undefined,
    format: r.format,
    size: r.size,
    coverSha256: r.coverSha256 ?? undefined,
    addedAt: ms(r.addedAt),
    updatedAt: hlcMs(r.hlc, r.addedAt),
    hlc: r.hlc,
    deletedAt: r.deletedAt === null ? undefined : ms(r.deletedAt),
    syncState: local?.syncState ?? "uploaded",
    dirty: 0,
  };
}

export function positionToSync(p: Position): SyncPosition {
  return {
    bookId: p.bookId,
    deviceId: p.deviceId,
    cfi: p.cfi,
    progress: p.progress,
    snippet: p.snippet || null,
    chapter: p.chapter || null,
    hlc: p.hlc,
    updatedAt: iso(p.updatedAt),
  };
}

export function positionFromSync(r: SyncPosition): Position {
  return {
    bookId: r.bookId,
    deviceId: r.deviceId,
    cfi: r.cfi,
    progress: r.progress,
    snippet: r.snippet ?? "",
    chapter: r.chapter ?? "",
    hlc: r.hlc,
    updatedAt: ms(r.updatedAt),
    dirty: 0,
  };
}

export function annotationToSync(a: Annotation): SyncAnnotation {
  return {
    id: a.id,
    bookId: a.bookId,
    kind: a.kind,
    cfiRange: a.cfiRange,
    color: a.color,
    text: a.text,
    note: a.note ?? null,
    createdAt: iso(a.createdAt),
    hlc: a.hlc,
    deletedAt: a.deletedAt === undefined ? null : iso(a.deletedAt),
  };
}

export function annotationFromSync(r: SyncAnnotation): Annotation {
  return {
    id: r.id,
    bookId: r.bookId,
    kind: r.kind,
    cfiRange: r.cfiRange,
    color: r.color,
    text: r.text,
    note: r.note ?? undefined,
    hlc: r.hlc,
    createdAt: ms(r.createdAt),
    updatedAt: hlcMs(r.hlc, r.createdAt),
    deletedAt: r.deletedAt === null ? undefined : ms(r.deletedAt),
    dirty: 0,
  };
}

export const eventToSync = (e: EventRow): SyncEvent => ({
  id: e.id,
  type: e.type,
  payload: e.payload,
  at: e.at,
  deviceId: e.deviceId,
});

export const eventFromSync = (r: SyncEvent): EventRow => ({ ...r, dirty: 0 });

export const settingToSync = (s: SettingRow): SyncSetting => ({ key: s.key, value: s.value, hlc: s.hlc });

export const settingFromSync = (r: SyncSetting): SettingRow => ({ ...r, dirty: 0 });

export function cardToSync(c: CardRow): SyncCard {
  return {
    id: c.id,
    reflectionId: c.reflectionId,
    front: c.front,
    back: c.back,
    fsrs: c.fsrs,
    due: iso(c.due),
    createdAt: iso(c.createdAt),
    hlc: c.hlc,
    deletedAt: c.deletedAt === undefined ? null : iso(c.deletedAt),
  };
}

export function cardFromSync(r: SyncCard): CardRow {
  const createdAt = ms(r.createdAt);
  // The due column mirrors the serialized card so both stay consistent.
  const card = deserializeFsrs(r.fsrs, createdAt);
  return {
    id: r.id,
    reflectionId: r.reflectionId,
    front: r.front,
    back: r.back,
    fsrs: r.fsrs,
    due: Number.isNaN(Date.parse(r.due)) ? card.due.getTime() : ms(r.due),
    createdAt,
    hlc: r.hlc,
    deletedAt: r.deletedAt === null ? undefined : ms(r.deletedAt),
    dirty: 0,
  };
}

export function reflectionToSync(r: Reflection): SyncReflection {
  return {
    id: r.id,
    sourceType: r.sourceType,
    sourceId: r.sourceId,
    sourceTitle: r.sourceTitle,
    prompt: r.prompt,
    text: r.text,
    inputMode: r.inputMode,
    audioSeconds: r.audioSeconds,
    createdAt: iso(r.createdAt),
    status: r.status,
    crystal: r.crystal,
    crystallizedAt: r.crystallizedAt === null ? null : iso(r.crystallizedAt),
    hlc: r.hlc,
    deletedAt: r.deletedAt === undefined ? null : iso(r.deletedAt),
  };
}

/** Keeps device-local fields (lang) from the existing row; never creates cards (the server does for MCP crystals). */
export function reflectionFromSync(r: SyncReflection, local?: Reflection): Reflection {
  const crystal = r.status === "crystallized" ? crystalFromUnknown(r.crystal) : null;
  return {
    ...local,
    id: r.id,
    sourceType: r.sourceType,
    sourceId: r.sourceId,
    sourceTitle: r.sourceTitle,
    prompt: r.prompt,
    text: r.text,
    inputMode: r.inputMode,
    audioSeconds: r.audioSeconds,
    createdAt: ms(r.createdAt),
    status: r.status,
    crystal,
    crystallizedAt: r.crystallizedAt === null ? null : ms(r.crystallizedAt),
    hlc: r.hlc,
    deletedAt: r.deletedAt === null ? undefined : ms(r.deletedAt),
    dirty: 0,
  };
}
