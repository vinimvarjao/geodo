import { levelFromXp } from "./level.js";
import { addDays, dayNumber, localTime, weekStart, weekday } from "./time.js";
import {
  DEFAULT_SETTINGS,
  type CrystallizationEvent,
  type DayStatus,
  type GeodoEvent,
  type GeodoState,
  type Mood,
  type RepairInfo,
  type Settings,
  type TodayStatus,
} from "./types.js";

export const FULL_MINUTES = 10;
export const MINIMUM_MINUTES = 3;
export const FULL_WORDS = 40;
export const FULL_AUDIO_SECONDS = 30;
export const REPAIR_EXTRA_NEEDED = 2;
export const REPAIR_WINDOW_DAYS = 2;
export const FREEZE_EVERY = 7;

const XP_PER_FIVE_MINUTES = 5;
const XP_CRYSTALLIZATION = 30;
const XP_FEYNMAN = 20;
const XP_REVIEW = 5;
const XP_WEEKLY_REVIEW = 100;

interface DayAgg {
  minutes: number;
  crystals: { at: number; full: boolean }[];
  feynman: number;
  reviews: number;
  weeklyReviews: number;
}

interface Halving {
  day: string;
  before: number;
  repaired: boolean;
}

function isFullCrystal(e: CrystallizationEvent): boolean {
  return (e.wordCount ?? 0) >= FULL_WORDS || (e.audioSeconds ?? 0) >= FULL_AUDIO_SECONDS;
}

export function classifyDay(agg: Pick<DayAgg, "minutes" | "crystals"> | undefined): DayStatus {
  if (!agg || agg.crystals.length === 0) return "none";
  if (agg.minutes >= FULL_MINUTES && agg.crystals.some((c) => c.full)) return "full";
  if (agg.minutes >= MINIMUM_MINUTES) return "minimum";
  return "none";
}

function emptyAgg(): DayAgg {
  return { minutes: 0, crystals: [], feynman: 0, reviews: 0, weeklyReviews: 0 };
}

function dayXp(agg: DayAgg | undefined, cap: number): number {
  if (!agg) return 0;
  const capped =
    Math.floor(agg.minutes / 5) * XP_PER_FIVE_MINUTES +
    agg.crystals.length * XP_CRYSTALLIZATION +
    agg.feynman * XP_FEYNMAN +
    agg.reviews * XP_REVIEW;
  return Math.min(cap, capped) + agg.weeklyReviews * XP_WEEKLY_REVIEW;
}

export function computeState(
  events: readonly GeodoEvent[],
  now: number,
  settings: Partial<Settings> = {},
): GeodoState {
  const cfg: Settings = { ...DEFAULT_SETTINGS, ...settings };
  const tz = cfg.timezone;
  const sorted = events
    .filter((e) => e.at <= now)
    .map((e, i) => ({ e, i }))
    .sort((a, b) => a.e.at - b.e.at || a.i - b.i)
    .map((x) => x.e);

  const days = new Map<string, DayAgg>();
  const agg = (day: string): DayAgg => {
    let a = days.get(day);
    if (!a) days.set(day, (a = emptyAgg()));
    return a;
  };
  const restChanges: { day: string; weekday: number | null }[] = [];
  const pauses: { from: number; to: number }[] = [];
  const repairs: { day: string; at: number }[] = [];
  let firstDay: string | null = null;

  for (const e of sorted) {
    const day = localTime(e.at, tz).day;
    if (firstDay === null || dayNumber(day) < dayNumber(firstDay)) firstDay = day;
    switch (e.type) {
      case "reading_session":
        agg(day).minutes += Math.max(0, e.minutes);
        break;
      case "crystallization": {
        const a = agg(day);
        a.crystals.push({ at: e.at, full: isFullCrystal(e) });
        if (e.feynman) a.feynman++;
        break;
      }
      case "review":
        agg(day).reviews++;
        break;
      case "weekly_review":
        agg(day).weeklyReviews++;
        break;
      case "rest_day_set":
        restChanges.push({ day, weekday: e.weekday });
        break;
      case "pause":
        pauses.push({ from: dayNumber(e.from), to: dayNumber(e.to) });
        break;
      case "repair_used":
        repairs.push({ day, at: e.at });
        break;
    }
  }

  const now_ = localTime(now, tz);
  const today = now_.day;
  const todayNum = dayNumber(today);

  const restWeekdayOn = (day: string): number | null => {
    let w = cfg.restWeekday;
    for (const c of restChanges) if (dayNumber(c.day) <= dayNumber(day)) w = c.weekday;
    return w;
  };
  const isPaused = (day: string): boolean => {
    const n = dayNumber(day);
    return pauses.some((p) => n >= p.from && n <= p.to);
  };
  const isRest = (day: string): boolean => restWeekdayOn(day) === weekday(day);

  const extraCrystals = (fromDay: string, untilMs: number): number => {
    let extra = 0;
    const end = localTime(untilMs, tz).day;
    for (let d = fromDay; dayNumber(d) <= dayNumber(end); d = addDays(d, 1)) {
      const n = (days.get(d)?.crystals ?? []).filter((c) => c.at <= untilMs).length;
      extra += Math.max(0, n - 1);
    }
    return extra;
  };

  let streak = 0;
  let longest = 0;
  let freezes = 0;
  let fullDays = 0;
  let minimumDays = 0;
  const halvings: Halving[] = [];

  const bump = (): void => {
    streak++;
    if (streak % FREEZE_EVERY === 0 && freezes < cfg.maxFreezes) freezes++;
    longest = Math.max(longest, streak);
  };

  const applyRepairs = (day: string): void => {
    for (const r of repairs.filter((x) => x.day === day)) {
      const h = [...halvings]
        .reverse()
        .find((x) => !x.repaired && dayNumber(day) - dayNumber(x.day) <= REPAIR_WINDOW_DAYS);
      if (!h) continue;
      if (extraCrystals(h.day, r.at) < REPAIR_EXTRA_NEEDED) continue;
      h.repaired = true;
      streak += h.before - Math.floor(h.before / 2);
      longest = Math.max(longest, streak);
    }
  };

  let todayStatus: TodayStatus = "none";
  const start = firstDay ?? today;
  for (let n = dayNumber(start); n <= todayNum; n++) {
    const day = addDays(start, n - dayNumber(start));
    const status = classifyDay(days.get(day));
    const isToday = n === todayNum;
    if (status === "full") fullDays++;
    if (status === "minimum") minimumDays++;
    const paused = isPaused(day);
    const rest = isRest(day);
    if (isToday) {
      todayStatus = paused ? "paused" : status === "none" && rest ? "rest" : status;
    }
    if (!paused && !rest) {
      if (status !== "none") bump();
      else if (!isToday && streak > 0) {
        if (freezes > 0) freezes--;
        else {
          halvings.push({ day, before: streak, repaired: false });
          streak = Math.floor(streak / 2);
        }
      }
    }
    applyRepairs(day);
  }

  let repair: RepairInfo | null = null;
  const open = [...halvings]
    .reverse()
    .find((h) => !h.repaired && todayNum - dayNumber(h.day) <= REPAIR_WINDOW_DAYS);
  if (open) {
    repair = {
      missedDay: open.day,
      deadlineDay: addDays(open.day, REPAIR_WINDOW_DAYS),
      extraCrystallizations: extraCrystals(open.day, now),
      needed: REPAIR_EXTRA_NEEDED,
      streakBeforeMiss: open.before,
    };
  }

  let mood: Mood;
  const done = todayStatus === "full" || todayStatus === "minimum";
  if (todayStatus === "paused") mood = "sleeping";
  else if (done) mood = "shining";
  else if (repair && dayNumber(repair.missedDay) === todayNum - 1) mood = "curled";
  else if (todayStatus !== "rest" && now_.hour >= cfg.worriedFromHour) mood = "worried";
  else mood = "open";

  let totalXp = 0;
  let weeklyXp = 0;
  const weekFrom = dayNumber(weekStart(today));
  for (const [day, a] of days) {
    const xp = dayXp(a, cfg.dailyXpCap);
    totalXp += xp;
    if (dayNumber(day) >= weekFrom && dayNumber(day) <= todayNum) weeklyXp += xp;
  }

  return {
    today,
    todayStatus,
    streak,
    longestStreak: longest,
    freezes,
    fullDays,
    minimumDays,
    halfCreditDays: fullDays + minimumDays / 2,
    totalXp,
    todayXp: dayXp(days.get(today), cfg.dailyXpCap),
    weeklyXp,
    level: levelFromXp(totalXp),
    mood,
    repair,
  };
}
