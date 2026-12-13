import { describe, expect, it } from "vitest";
import { localDayOf, zonedTimeToMs } from "./dates";
import {
  countIgnored,
  DEFAULT_REMINDER_PREFS,
  MAX_IGNORED,
  planReminders,
  restChangeLockedUntil,
  restResolver,
  sanitizePrefs,
  type PlanInput,
} from "./scheduler";

const tz = "America/Sao_Paulo";
// Wednesday 2026-03-04 10:00 local
const now = zonedTimeToMs("2026-03-04", "10:00", tz);
const prefs = { ...DEFAULT_REMINDER_PREFS, enabled: true };

function input(patch: Partial<PlanInput> = {}): PlanInput {
  return {
    now,
    timezone: tz,
    prefs,
    todayStatus: "none",
    worriedFromHour: 18,
    restWeekdayOn: () => null,
    pauses: [],
    ...patch,
  };
}
const days = (p: ReturnType<typeof planReminders>) => p.map((r) => r.day);

describe("zonedTimeToMs", () => {
  it("converts wall clock in a timezone to the right instant", () => {
    expect(new Date(zonedTimeToMs("2026-03-04", "19:00", tz)).toISOString()).toBe("2026-03-04T22:00:00.000Z");
    expect(localDayOf(zonedTimeToMs("2026-03-04", "23:30", tz), tz)).toBe("2026-03-04");
  });
});

describe("planReminders", () => {
  it("returns nothing when disabled", () => {
    expect(planReminders(input({ prefs: { ...prefs, enabled: false } }))).toEqual([]);
  });

  it("plans one per day at the chosen time, capped by the unanswered limit", () => {
    const plan = planReminders(input());
    expect(plan).toHaveLength(MAX_IGNORED);
    expect(days(plan)).toEqual(["2026-03-04", "2026-03-05", "2026-03-06"]);
    expect(new Date(plan[0]!.at).toISOString()).toBe("2026-03-04T22:00:00.000Z");
  });

  it("skips today when the goal is already done", () => {
    for (const todayStatus of ["full", "minimum"] as const) {
      expect(days(planReminders(input({ todayStatus })))[0]).toBe("2026-03-05");
    }
  });

  it("skips today on a rest day or pause status", () => {
    expect(days(planReminders(input({ todayStatus: "rest" })))[0]).toBe("2026-03-05");
    expect(days(planReminders(input({ todayStatus: "paused" })))[0]).toBe("2026-03-05");
  });

  it("skips future rest weekdays", () => {
    const plan = planReminders(input({ restWeekdayOn: () => 4 })); // Thursday 03-05
    expect(days(plan)).not.toContain("2026-03-05");
    expect(days(plan)[0]).toBe("2026-03-04");
    expect(days(plan)[1]).toBe("2026-03-06");
  });

  it("skips paused days entirely", () => {
    const plan = planReminders(input({ pauses: [{ from: "2026-03-04", to: "2026-03-10" }] }));
    expect(plan).toEqual([]);
    const later = planReminders(input({ pauses: [{ from: "2026-03-04", to: "2026-03-05" }] }));
    expect(days(later)[0]).toBe("2026-03-06");
  });

  it("skips a time that already passed today", () => {
    const late = zonedTimeToMs("2026-03-04", "20:00", tz);
    expect(days(planReminders(input({ now: late })))[0]).toBe("2026-03-05");
  });

  it("allows at most two a day and orders them by time", () => {
    const two = { ...prefs, secondEnabled: true, secondTime: "12:00" };
    const plan = planReminders(input({ prefs: two, ignoredCount: 0 }));
    expect(plan.slice(0, 2).map((r) => r.slot)).toEqual([2, 1]);
    const perDay = new Map<string, number>();
    for (const r of plan) perDay.set(r.day, (perDay.get(r.day) ?? 0) + 1);
    expect(Math.max(...perDay.values())).toBeLessThanOrEqual(2);
    expect(plan).toHaveLength(MAX_IGNORED);
  });

  it("ignores a second reminder at the same minute as the first", () => {
    const same = { ...prefs, secondEnabled: true, secondTime: prefs.time };
    const perDay = planReminders(input({ prefs: same })).filter((r) => r.day === "2026-03-04");
    expect(perDay).toHaveLength(1);
  });

  it("stops after three unanswered reminders", () => {
    expect(planReminders(input({ ignoredCount: MAX_IGNORED }))).toEqual([]);
    expect(planReminders(input({ ignoredCount: 2 }))).toHaveLength(1);
  });

  it("picks the kind from time of day and open repair", () => {
    expect(planReminders(input({ worriedFromHour: 18 }))[0]!.kind).toBe("worried");
    expect(planReminders(input({ worriedFromHour: 20 }))[0]!.kind).toBe("open");
    const repair = planReminders(input({ repairDeadlineDay: "2026-03-05" }));
    expect(repair.map((r) => r.kind)).toEqual(["repair", "repair", "worried"]);
  });

  it("uses unique ids per day and slot", () => {
    const two = { ...prefs, secondEnabled: true, secondTime: "12:00" };
    const ids = planReminders(input({ prefs: two, ignoredCount: 0 })).map((r) => r.id);
    expect(new Set(ids).size).toBe(ids.length);
  });
});

describe("countIgnored", () => {
  it("counts reminders already fired", () => {
    expect(countIgnored([{ at: 1 }, { at: 5 }, { at: 10 }], 5)).toBe(2);
  });
});

describe("rest day helpers", () => {
  const set = (at: number, weekday: number | null) => ({ type: "rest_day_set" as const, at, weekday });
  it("applies rest changes from their own day on", () => {
    const resolve = restResolver([set(zonedTimeToMs("2026-03-10", "00:00", tz), 0)], tz, 3);
    expect(resolve("2026-03-09")).toBe(3);
    expect(resolve("2026-03-10")).toBe(0);
  });
  it("locks changes for a week", () => {
    const events = [set(zonedTimeToMs("2026-03-05", "00:00", tz), 0)];
    expect(restChangeLockedUntil(events, tz, "2026-03-04")).toBe("2026-03-11");
    expect(restChangeLockedUntil(events, tz, "2026-03-11")).toBeNull();
    expect(restChangeLockedUntil([], tz, "2026-03-04")).toBeNull();
  });
});

describe("sanitizePrefs", () => {
  it("falls back to defaults on bad data", () => {
    expect(sanitizePrefs({ enabled: true, time: "25:00", intention: "  tomo café  " })).toEqual({
      ...DEFAULT_REMINDER_PREFS,
      enabled: true,
      intention: "tomo café",
    });
    expect(sanitizePrefs(null)).toEqual(DEFAULT_REMINDER_PREFS);
  });
});
