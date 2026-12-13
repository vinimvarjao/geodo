import { localDay, type GeodoEvent } from "@geodo/core";
import type { CardRow } from "../../data/types";
import { cardState } from "../../data/cards";
import type { Reflection } from "../../data/reflections";

const DAY_MS = 86_400_000;

function dayNumber(day: string): number {
  const [y, m, d] = day.split("-").map(Number) as [number, number, number];
  return Math.round(Date.UTC(y, m - 1, d) / DAY_MS);
}

function dayFromNumber(n: number): string {
  return new Date(n * DAY_MS).toISOString().slice(0, 10);
}

export interface WeekBounds {
  /** ISO week id such as 2026-W11. */
  key: string;
  /** Monday, YYYY-MM-DD in the given timezone. */
  startDay: string;
  /** Sunday, YYYY-MM-DD in the given timezone. */
  endDay: string;
}

export function weekBounds(at: number, timezone: string): WeekBounds {
  const n = dayNumber(localDay(at, timezone));
  const monday = n - ((n + 3) % 7);
  const thursday = monday + 3;
  const year = Number(dayFromNumber(thursday).slice(0, 4));
  const jan1 = dayNumber(`${year}-01-01`);
  const week = Math.floor((thursday - jan1) / 7) + 1;
  return {
    key: `${year}-W${String(week).padStart(2, "0")}`,
    startDay: dayFromNumber(monday),
    endDay: dayFromNumber(monday + 6),
  };
}

export function inWeek(at: number, week: WeekBounds, timezone: string): boolean {
  const day = localDay(at, timezone);
  return day >= week.startDay && day <= week.endDay;
}

/** True when a weekly_review event already exists in the ISO week of `at`. */
export function hasWeeklyReview(events: readonly GeodoEvent[], at: number, timezone: string): boolean {
  const week = weekBounds(at, timezone);
  return events.some((e) => e.type === "weekly_review" && inWeek(e.at, week, timezone));
}

export function weekCrystals(reflections: readonly Reflection[], at: number, timezone: string): Reflection[] {
  const week = weekBounds(at, timezone);
  return reflections
    .filter((r) => r.deletedAt === undefined && r.status === "crystallized" && inWeek(r.crystallizedAt ?? r.createdAt, week, timezone))
    .sort((a, b) => (a.crystallizedAt ?? a.createdAt) - (b.crystallizedAt ?? b.createdAt));
}

/** Due cards with the most lapses first, then the lowest stability. */
export function hardestCards(rows: readonly CardRow[], limit: number, now: number): CardRow[] {
  return rows
    .filter((r) => r.deletedAt === undefined && r.due <= now)
    .map((row) => ({ row, card: cardState(row, now) }))
    .sort((a, b) => b.card.lapses - a.card.lapses || a.card.stability - b.card.stability || a.row.id.localeCompare(b.row.id))
    .slice(0, limit)
    .map((x) => x.row);
}

export interface WeekMetrics {
  daysActive: number;
  wordsWritten: number;
  cardsReviewed: number;
}

export function weekMetrics(events: readonly GeodoEvent[], at: number, timezone: string): WeekMetrics {
  const week = weekBounds(at, timezone);
  const days = new Set<string>();
  let wordsWritten = 0;
  let cardsReviewed = 0;
  for (const e of events) {
    if (!inWeek(e.at, week, timezone)) continue;
    if (e.type === "reading_session" || e.type === "crystallization" || e.type === "review") days.add(localDay(e.at, timezone));
    if (e.type === "crystallization") wordsWritten += e.wordCount ?? 0;
    if (e.type === "review") cardsReviewed += 1;
  }
  return { daysActive: days.size, wordsWritten, cardsReviewed };
}
