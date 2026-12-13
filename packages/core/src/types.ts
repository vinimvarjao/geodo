export type SourceType = "book" | "article" | "video";

export interface ReadingSessionEvent {
  type: "reading_session";
  at: number;
  minutes: number;
  sourceType: SourceType;
  sourceId: string;
}

export interface CrystallizationEvent {
  type: "crystallization";
  at: number;
  wordCount?: number;
  audioSeconds?: number;
  feynman?: boolean;
  sourceId: string;
}

export interface ReviewEvent {
  type: "review";
  at: number;
  cardId: string;
  rating: 1 | 2 | 3 | 4;
}

export interface WeeklyReviewEvent {
  type: "weekly_review";
  at: number;
}

export interface RestDaySetEvent {
  type: "rest_day_set";
  at: number;
  weekday: number | null;
}

export interface PauseEvent {
  type: "pause";
  at: number;
  from: string;
  to: string;
}

export interface RepairUsedEvent {
  type: "repair_used";
  at: number;
}

export type GeodoEvent =
  | ReadingSessionEvent
  | CrystallizationEvent
  | ReviewEvent
  | WeeklyReviewEvent
  | RestDaySetEvent
  | PauseEvent
  | RepairUsedEvent;

export interface Settings {
  timezone: string;
  restWeekday: number | null;
  worriedFromHour: number;
  dailyXpCap: number;
  maxFreezes: number;
}

export const DEFAULT_SETTINGS: Settings = {
  timezone: "UTC",
  restWeekday: null,
  worriedFromHour: 18,
  dailyXpCap: 200,
  maxFreezes: 2,
};

export type DayStatus = "full" | "minimum" | "none";
export type TodayStatus = DayStatus | "rest" | "paused";
export type Mood = "shining" | "open" | "worried" | "curled" | "sleeping";

export interface LevelInfo {
  level: number;
  xpIntoLevel: number;
  xpForNextLevel: number;
}

export interface RepairInfo {
  missedDay: string;
  deadlineDay: string;
  extraCrystallizations: number;
  needed: number;
  streakBeforeMiss: number;
}

export interface GeodoState {
  today: string;
  todayStatus: TodayStatus;
  streak: number;
  longestStreak: number;
  freezes: number;
  fullDays: number;
  minimumDays: number;
  halfCreditDays: number;
  totalXp: number;
  todayXp: number;
  weeklyXp: number;
  questXp: number;
  level: LevelInfo;
  mood: Mood;
  repair: RepairInfo | null;
}
