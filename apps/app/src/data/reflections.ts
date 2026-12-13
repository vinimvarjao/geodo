import type { Crystal } from "@geodo/core";
import { parseCrystal } from "@geodo/core";
import type { SyncReflection } from "@geodo/client";
import { db as defaultDb, type GeodoDb } from "./db";
import * as clock from "./hlc";
import type { Dirty } from "./types";

export type ReflectionSourceType = SyncReflection["sourceType"];
export type ReflectionPrompt = SyncReflection["prompt"];
export type ReflectionStatus = SyncReflection["status"];

export interface Reflection {
  id: string;
  sourceType: ReflectionSourceType;
  sourceId: string | null;
  sourceTitle: string;
  prompt: ReflectionPrompt;
  text: string;
  inputMode: "text" | "voice";
  audioSeconds: number | null;
  /** Language the reflection was written in; used to localize the AI prompt. Device-local. */
  lang?: "pt-BR" | "en";
  createdAt: number;
  status: ReflectionStatus;
  crystal: Crystal | null;
  crystallizedAt: number | null;
  hlc: string;
  deletedAt?: number;
  dirty?: Dirty;
}

export interface NewReflection {
  sourceType: ReflectionSourceType;
  sourceId: string | null;
  sourceTitle: string;
  prompt: ReflectionPrompt;
  text: string;
  inputMode: "text" | "voice";
  audioSeconds: number | null;
  lang: "pt-BR" | "en";
}

export function countWords(text: string): number {
  const trimmed = text.trim();
  return trimmed ? trimmed.split(/\s+/).length : 0;
}

export async function createReflection(input: NewReflection, store: GeodoDb = defaultDb, at = Date.now()): Promise<Reflection> {
  const row: Reflection = {
    ...input,
    id: crypto.randomUUID(),
    createdAt: at,
    status: "pending",
    crystal: null,
    crystallizedAt: null,
    hlc: clock.now(),
    dirty: 1,
  };
  await store.reflections.add(row);
  return row;
}

/** Stores a validated crystal on a reflection (new hlc, dirty). Returns false if it is missing or already crystallized. */
export async function saveCrystal(id: string, crystal: Crystal, store: GeodoDb = defaultDb, at = Date.now()): Promise<boolean> {
  return store.transaction("rw", store.reflections, async () => {
    const current = await store.reflections.get(id);
    if (!current || current.deletedAt !== undefined) return false;
    await store.reflections.put({ ...current, status: "crystallized", crystal, crystallizedAt: at, hlc: clock.now(), dirty: 1 });
    return true;
  });
}

export async function deleteReflection(id: string, store: GeodoDb = defaultDb, at = Date.now()): Promise<void> {
  await store.reflections.where("id").equals(id).modify({ deletedAt: at, hlc: clock.now(), dirty: 1 });
}

export async function listReflections(status: ReflectionStatus, store: GeodoDb = defaultDb): Promise<Reflection[]> {
  const rows = await store.reflections.where("status").equals(status).toArray();
  return rows.filter((r) => r.deletedAt === undefined).sort((a, b) => b.createdAt - a.createdAt);
}

/** Normalizes the untrusted crystal blob that arrives from the server. */
export function crystalFromUnknown(value: unknown): Crystal | null {
  if (value === null || value === undefined) return null;
  const parsed = parseCrystal(value);
  return parsed.ok ? parsed.value : null;
}
