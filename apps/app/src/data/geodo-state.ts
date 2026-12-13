import { computeState, type GeodoEvent, type GeodoState, type PauseEvent, type Settings } from "@geodo/core";
import { useEffect, useState } from "react";
import { addDays, dayNumber } from "../features/habits/dates";
import { db as defaultDb, type GeodoDb } from "./db";
import { loadGeodoEvents } from "./events";
import { useLive } from "./live";
import { getSetting } from "./settings";

export const WORRIED_HOUR_KEY = "habits:worriedFromHour";
export const PAUSE_RESUMES_KEY = "habits:pauseResumes";

export interface PauseResume {
  /** When the user pressed resume; only pauses recorded before this are shortened. */
  at: number;
  /** First local day that counts again. */
  day: string;
}

export interface GeodoSnapshot {
  now: number;
  settings: Partial<Settings>;
  /** Events with resumed pauses already shortened. */
  events: GeodoEvent[];
  state: GeodoState;
}

export function deviceTimezone(): string {
  return Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
}

export function isValidHour(value: unknown): value is number {
  return typeof value === "number" && Number.isInteger(value) && value >= 0 && value <= 23;
}

export async function loadGeodoSettings(
  store: GeodoDb = defaultDb,
  timezone: string = deviceTimezone(),
): Promise<Partial<Settings>> {
  const settings: Partial<Settings> = { timezone };
  const worried = await getSetting<unknown>(WORRIED_HOUR_KEY, store);
  if (isValidHour(worried)) settings.worriedFromHour = worried;
  return settings;
}

export async function loadPauseResumes(store: GeodoDb = defaultDb): Promise<PauseResume[]> {
  const value = await getSetting<unknown>(PAUSE_RESUMES_KEY, store);
  if (!Array.isArray(value)) return [];
  return value.filter(
    (r): r is PauseResume =>
      typeof r === "object" && r !== null && typeof (r as PauseResume).at === "number" && typeof (r as PauseResume).day === "string",
  );
}

/** Shortens pauses the user ended early; the engine itself only ever adds pause days. */
export function applyPauseResumes(events: readonly GeodoEvent[], resumes: readonly PauseResume[]): GeodoEvent[] {
  if (resumes.length === 0) return [...events];
  const out: GeodoEvent[] = [];
  for (const e of events) {
    if (e.type !== "pause") {
      out.push(e);
      continue;
    }
    let to = e.to;
    for (const r of resumes) {
      if (e.at > r.at) continue;
      const last = addDays(r.day, -1);
      if (dayNumber(last) < dayNumber(to)) to = last;
    }
    if (dayNumber(to) < dayNumber(e.from)) continue;
    out.push(to === e.to ? e : ({ ...e, to } satisfies PauseEvent));
  }
  return out;
}

export async function loadGeodoState(now: number = Date.now(), store: GeodoDb = defaultDb): Promise<GeodoSnapshot> {
  const [settings, events, resumes] = await Promise.all([
    loadGeodoSettings(store),
    loadGeodoEvents(),
    loadPauseResumes(store),
  ]);
  const adjusted = applyPauseResumes(events, resumes);
  return { now, settings, events: adjusted, state: computeState(adjusted, now, settings) };
}

/** Live state that also refreshes every minute so time-based moods (worried) update. */
export function useGeodoState(): GeodoSnapshot | undefined {
  const [tick, setTick] = useState(0);
  useEffect(() => {
    const id = window.setInterval(() => setTick((n) => n + 1), 60_000);
    return () => window.clearInterval(id);
  }, []);
  return useLive(() => loadGeodoState(), [tick]);
}
