import { classifyDay, isFullCrystal } from "./day.js";
import { dayNumber, localTime, weekStart } from "./time.js";
import { DEFAULT_SETTINGS, type GeodoEvent, type Settings } from "./types.js";

export type QuestPeriod = "daily" | "weekly" | "monthly";

export interface QuestProgress {
  id: string;
  period: QuestPeriod;
  periodKey: string;
  target: number;
  progress: number;
  done: boolean;
  xp: number;
}

export interface CompletedQuest {
  id: string;
  period: QuestPeriod;
  periodKey: string;
  xp: number;
  /** Local day (YYYY-MM-DD) on which the quest was completed. */
  day: string;
}

interface QuestDef {
  id: string;
  period: QuestPeriod;
  target: number;
  xp: number;
  measure: (events: readonly GeodoEvent[], tz: string) => number;
}

const countWhere = (events: readonly GeodoEvent[], pred: (e: GeodoEvent) => boolean): number =>
  events.reduce((n, e) => n + (pred(e) ? 1 : 0), 0);

const DAILY_POOL: readonly QuestDef[] = [
  {
    id: "daily_feynman",
    period: "daily",
    target: 1,
    xp: 25,
    measure: (ev) => countWhere(ev, (e) => e.type === "crystallization" && e.feynman === true),
  },
  {
    id: "daily_speak",
    period: "daily",
    target: 1,
    xp: 25,
    measure: (ev) =>
      countWhere(ev, (e) => e.type === "crystallization" && (e.audioSeconds ?? 0) >= 60),
  },
  {
    id: "daily_review",
    period: "daily",
    target: 10,
    xp: 20,
    measure: (ev) => countWhere(ev, (e) => e.type === "review"),
  },
];

const WEEKLY: readonly QuestDef[] = [
  {
    id: "weekly_sources",
    period: "weekly",
    target: 3,
    xp: 80,
    measure: (ev) =>
      new Set(ev.flatMap((e) => (e.type === "crystallization" ? [e.sourceId] : []))).size,
  },
  {
    id: "weekly_full_days",
    period: "weekly",
    target: 5,
    xp: 120,
    measure: (ev, tz) => {
      const days = new Map<string, { minutes: number; crystals: { full: boolean }[] }>();
      for (const e of ev) {
        if (e.type !== "reading_session" && e.type !== "crystallization") continue;
        const day = localTime(e.at, tz).day;
        let a = days.get(day);
        if (!a) days.set(day, (a = { minutes: 0, crystals: [] }));
        if (e.type === "reading_session") a.minutes += Math.max(0, e.minutes);
        else a.crystals.push({ full: isFullCrystal(e) });
      }
      let n = 0;
      for (const a of days.values()) if (classifyDay(a) === "full") n++;
      return n;
    },
  },
  {
    id: "weekly_review",
    period: "weekly",
    target: 1,
    xp: 60,
    measure: (ev) => countWhere(ev, (e) => e.type === "weekly_review"),
  },
];

const MONTHLY: readonly QuestDef[] = [
  {
    id: "monthly_synthesis",
    period: "monthly",
    target: 1,
    xp: 150,
    measure: (ev) =>
      countWhere(ev, (e) => e.type === "crystallization" && (e.wordCount ?? 0) >= 300),
  },
  {
    id: "monthly_crystals",
    period: "monthly",
    target: 20,
    xp: 200,
    measure: (ev) => countWhere(ev, (e) => e.type === "crystallization"),
  },
];

/** Two of the three daily quests, rotating deterministically with the day key. */
export function dailyQuestsFor(day: string): QuestDef[] {
  const skip = ((dayNumber(day) % 3) + 3) % 3;
  return DAILY_POOL.filter((_, i) => i !== skip);
}

function defsFor(period: QuestPeriod, key: string): readonly QuestDef[] {
  if (period === "daily") return dailyQuestsFor(key);
  return period === "weekly" ? WEEKLY : MONTHLY;
}

function keyOf(period: QuestPeriod, day: string): string {
  if (period === "daily") return day;
  if (period === "weekly") return weekStart(day);
  return day.slice(0, 7);
}

interface Dated {
  e: GeodoEvent;
  day: string;
}

function prepare(events: readonly GeodoEvent[], now: number, tz: string): Dated[] {
  return events
    .map((e, i) => ({ e, i }))
    .filter((x) => x.e.at <= now)
    .sort((a, b) => a.e.at - b.e.at || a.i - b.i)
    .map((x) => ({ e: x.e, day: localTime(x.e.at, tz).day }));
}

function evaluate(
  def: QuestDef,
  inPeriod: readonly Dated[],
  tz: string,
): { progress: number; doneDay: string | null } {
  const evs = inPeriod.map((d) => d.e);
  const progress = def.measure(evs, tz);
  if (progress < def.target) return { progress, doneDay: null };
  // measures are monotonic over event prefixes: binary search the first completing event
  let lo = 1;
  let hi = evs.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (def.measure(evs.slice(0, mid), tz) >= def.target) hi = mid;
    else lo = mid + 1;
  }
  return { progress, doneDay: inPeriod[lo - 1]!.day };
}

function group(dated: readonly Dated[], period: QuestPeriod): Map<string, Dated[]> {
  const map = new Map<string, Dated[]>();
  for (const d of dated) {
    const k = keyOf(period, d.day);
    const list = map.get(k);
    if (list) list.push(d);
    else map.set(k, [d]);
  }
  return map;
}

export function computeQuests(
  events: readonly GeodoEvent[],
  now: number,
  settings: Partial<Settings> = {},
): QuestProgress[] {
  const tz = { ...DEFAULT_SETTINGS, ...settings }.timezone;
  const today = localTime(now, tz).day;
  const dated = prepare(events, now, tz);
  const out: QuestProgress[] = [];
  for (const period of ["daily", "weekly", "monthly"] as const) {
    const key = keyOf(period, today);
    const inPeriod = dated.filter((d) => keyOf(period, d.day) === key);
    for (const def of defsFor(period, key)) {
      const { progress } = evaluate(def, inPeriod, tz);
      out.push({
        id: def.id,
        period,
        periodKey: key,
        target: def.target,
        progress: Math.min(progress, def.target),
        done: progress >= def.target,
        xp: def.xp,
      });
    }
  }
  return out;
}

/** Every quest completed across the whole history (each period instance counted once). */
export function completedQuests(
  events: readonly GeodoEvent[],
  now: number,
  settings: Partial<Settings> = {},
): CompletedQuest[] {
  const tz = { ...DEFAULT_SETTINGS, ...settings }.timezone;
  const dated = prepare(events, now, tz);
  const out: CompletedQuest[] = [];
  for (const period of ["daily", "weekly", "monthly"] as const) {
    for (const [key, inPeriod] of group(dated, period)) {
      for (const def of defsFor(period, key)) {
        const { doneDay } = evaluate(def, inPeriod, tz);
        if (doneDay) out.push({ id: def.id, period, periodKey: key, xp: def.xp, day: doneDay });
      }
    }
  }
  return out;
}

