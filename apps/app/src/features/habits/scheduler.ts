import type { GeodoEvent, TodayStatus } from "@geodo/core";
import { addDays, dayNumber, localDayOf, weekdayOf, zonedTimeToMs } from "./dates";

export const HORIZON_DAYS = 7;
export const MAX_PER_DAY = 2;
/** Notifications that may go unanswered before reminders stop until the app is opened again. */
export const MAX_IGNORED = 3;

export interface ReminderPrefs {
  enabled: boolean;
  time: string;
  secondEnabled: boolean;
  secondTime: string;
  intention: string;
}

export const DEFAULT_REMINDER_PREFS: ReminderPrefs = {
  enabled: false,
  time: "19:00",
  secondEnabled: false,
  secondTime: "21:00",
  intention: "",
};

export type ReminderKind = "open" | "worried" | "repair";

export interface PlannedReminder {
  id: number;
  at: number;
  day: string;
  slot: 1 | 2;
  kind: ReminderKind;
  variant: number;
}

export interface PlanInput {
  now: number;
  timezone: string;
  prefs: ReminderPrefs;
  todayStatus: TodayStatus;
  worriedFromHour: number;
  restWeekdayOn: (day: string) => number | null;
  pauses: readonly { from: string; to: string }[];
  repairDeadlineDay?: string | null;
  /** Reminders already delivered without the app being opened since. */
  ignoredCount?: number;
}

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

export function isValidTime(value: unknown): value is string {
  return typeof value === "string" && TIME.test(value);
}

export function sanitizePrefs(value: unknown): ReminderPrefs {
  const v = (typeof value === "object" && value !== null ? value : {}) as Partial<Record<keyof ReminderPrefs, unknown>>;
  const d = DEFAULT_REMINDER_PREFS;
  return {
    enabled: v.enabled === true,
    time: isValidTime(v.time) ? v.time : d.time,
    secondEnabled: v.secondEnabled === true,
    secondTime: isValidTime(v.secondTime) ? v.secondTime : d.secondTime,
    intention: typeof v.intention === "string" ? v.intention.trim().slice(0, 120) : "",
  };
}

/** Rest weekday that applies on a given local day, honoring changes scheduled for later days. */
export function restResolver(
  events: readonly GeodoEvent[],
  timezone: string,
  fallback: number | null = null,
): (day: string) => number | null {
  const changes = events
    .flatMap((e) => (e.type === "rest_day_set" ? [{ at: e.at, weekday: e.weekday }] : []))
    .sort((a, b) => a.at - b.at)
    .map((c) => ({ day: localDayOf(c.at, timezone), weekday: c.weekday }));
  return (day) => {
    let w = fallback;
    for (const c of changes) if (dayNumber(c.day) <= dayNumber(day)) w = c.weekday;
    return w;
  };
}

/** Day on which the rest weekday may be changed again (one change per week), or null when free. */
export function restChangeLockedUntil(
  events: readonly GeodoEvent[],
  timezone: string,
  today: string,
): string | null {
  let last: number | null = null;
  for (const e of events) if (e.type === "rest_day_set" && (last === null || e.at > last)) last = e.at;
  if (last === null) return null;
  const until = addDays(localDayOf(last, timezone), 6);
  return dayNumber(today) < dayNumber(until) ? until : null;
}

export function pausesFromEvents(events: readonly GeodoEvent[]): { from: string; to: string }[] {
  const out: { from: string; to: string }[] = [];
  for (const e of events) if (e.type === "pause") out.push({ from: e.from, to: e.to });
  return out;
}

function dayIsPaused(day: string, pauses: PlanInput["pauses"]): boolean {
  const n = dayNumber(day);
  return pauses.some((p) => n >= dayNumber(p.from) && n <= dayNumber(p.to));
}

/** Deterministic message variant so a given day always reads the same, but days differ. */
export function variantFor(day: string, slot: number): number {
  return dayNumber(day) * 2 + slot;
}

/**
 * The reminders to schedule next. Skips today when the goal is done, rest days and paused days,
 * never exceeds two per day, and stops after `MAX_IGNORED` unanswered reminders.
 */
export function planReminders(input: PlanInput): PlannedReminder[] {
  const { now, timezone, prefs } = input;
  if (!prefs.enabled) return [];
  const budget = MAX_IGNORED - (input.ignoredCount ?? 0);
  if (budget <= 0) return [];

  const times: { slot: 1 | 2; time: string }[] = [{ slot: 1, time: prefs.time }];
  if (prefs.secondEnabled && prefs.secondTime !== prefs.time) times.push({ slot: 2, time: prefs.secondTime });
  times.sort((a, b) => a.time.localeCompare(b.time));
  const limited = times.slice(0, MAX_PER_DAY);

  const today = localDayOf(now, timezone);
  const out: PlannedReminder[] = [];
  for (let i = 0; i < HORIZON_DAYS; i++) {
    const day = addDays(today, i);
    if (i === 0 && ["full", "minimum", "rest", "paused"].includes(input.todayStatus)) continue;
    if (input.restWeekdayOn(day) === weekdayOf(day)) continue;
    if (dayIsPaused(day, input.pauses)) continue;
    for (const { slot, time } of limited) {
      const at = zonedTimeToMs(day, time, timezone);
      if (at <= now) continue;
      const hour = Number(time.slice(0, 2));
      let kind: ReminderKind = hour >= input.worriedFromHour ? "worried" : "open";
      if (input.repairDeadlineDay && dayNumber(day) <= dayNumber(input.repairDeadlineDay)) kind = "repair";
      out.push({ id: dayNumber(day) * 10 + slot, at, day, slot, kind, variant: variantFor(day, slot) });
      if (out.length >= budget) return out;
    }
  }
  return out;
}

/** How many planned reminders have already fired (and so went unanswered) before the app was opened. */
export function countIgnored(plan: readonly { at: number }[], now: number): number {
  return plan.filter((p) => p.at <= now).length;
}
