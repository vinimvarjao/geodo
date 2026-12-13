import { describe, expect, it } from "vitest";
import { computeState, type GeodoEvent, type Settings } from "./index.js";
import { addDays } from "./time.js";

const base = "2026-03-02";
const ms = (day: string, hm = "12:00", offsetHours = 0) =>
  Date.parse(`${day}T${hm}:00Z`) + offsetHours * 3_600_000;

const read = (day: string, minutes: number, hm = "12:00"): GeodoEvent => ({
  type: "reading_session", at: ms(day, hm), minutes, sourceType: "book", sourceId: "b1",
});
const crystal = (day: string, extra: Partial<Extract<GeodoEvent, { type: "crystallization" }>> = {}, hm = "12:05"): GeodoEvent => ({
  type: "crystallization", at: ms(day, hm), wordCount: 50, sourceId: "b1", ...extra,
});
const full = (day: string): GeodoEvent[] => [read(day, 10), crystal(day)];
const minimum = (day: string): GeodoEvent[] => [read(day, 3), crystal(day, { wordCount: 5 })];
const run = (offsets: number[], make = full): GeodoEvent[] =>
  offsets.flatMap((o) => make(addDays(base, o)));
const range = (a: number, b: number) => Array.from({ length: b - a + 1 }, (_, i) => a + i);
const d = (n: number) => addDays(base, n);
const state = (events: GeodoEvent[], day: string, hm = "12:30", s: Partial<Settings> = {}) =>
  computeState(events, ms(day, hm), s);

describe("day classification", () => {
  it("full day needs 10 minutes and a substantial crystallization", () => {
    const s = state(full(base), base);
    expect(s.todayStatus).toBe("full");
    expect(s.streak).toBe(1);
    expect(s.halfCreditDays).toBe(1);
  });

  it("audio of 30 seconds counts as substantial", () => {
    const e = [read(base, 12), crystal(base, { wordCount: undefined, audioSeconds: 30 })];
    expect(state(e, base).todayStatus).toBe("full");
  });

  it("minimum day keeps the streak and counts as half", () => {
    const s = state(minimum(base), base);
    expect(s.todayStatus).toBe("minimum");
    expect(s.streak).toBe(1);
    expect(s.halfCreditDays).toBe(0.5);
  });

  it("10 minutes with only a short crystallization is minimum", () => {
    const e = [read(base, 15), crystal(base, { wordCount: 10 })];
    expect(state(e, base).todayStatus).toBe("minimum");
  });

  it("reading without crystallization does not count", () => {
    expect(state([read(base, 30)], base).todayStatus).toBe("none");
  });

  it("crystallization without enough reading does not count", () => {
    expect(state([read(base, 2), crystal(base)], base).todayStatus).toBe("none");
  });

  it("sessions accumulate within a day", () => {
    const e = [read(base, 6, "08:00"), read(base, 5, "09:00"), crystal(base)];
    expect(state(e, base).todayStatus).toBe("full");
  });
});

describe("xp", () => {
  it("awards 5 xp per full 5 minutes", () => {
    expect(state([read(base, 14)], base).totalXp).toBe(10);
  });

  it("awards crystallization, feynman and review xp", () => {
    const e: GeodoEvent[] = [
      crystal(base, { feynman: true }),
      { type: "review", at: ms(base), cardId: "c", rating: 3 },
      { type: "review", at: ms(base), cardId: "c2", rating: 3 },
    ];
    const s = state(e, base);
    expect(s.totalXp - s.questXp).toBe(30 + 20 + 10);
  });

  it("caps daily xp at 200 but not the weekly review", () => {
    const e: GeodoEvent[] = [
      read(base, 300),
      crystal(base),
      { type: "weekly_review", at: ms(base) },
    ];
    const s = state(e, base);
    expect(s.todayXp - s.questXp).toBe(300);
    expect(s.totalXp - s.questXp).toBe(300);
  });

  it("cap applies per day", () => {
    const e = [read(base, 300), read(d(1), 300)];
    expect(state(e, d(1)).totalXp).toBe(400);
  });

  it("weekly xp covers the current Monday-based week only", () => {
    const e = [read("2026-03-01", 50), read("2026-03-02", 25), read("2026-03-04", 10)];
    const s = state(e, "2026-03-04");
    expect(s.weeklyXp).toBe(25 + 10);
    expect(s.totalXp).toBe(50 + 25 + 10);
  });

  it("derives level from total xp", () => {
    expect(state([], base).level.level).toBe(1);
    const s = state([read(base, 100)], base);
    expect(s.totalXp).toBe(100);
    expect(s.level).toEqual({ level: 2, xpIntoLevel: 0, xpForNextLevel: 200 });
  });
});

describe("streak, freezes", () => {
  it("increments on consecutive full and minimum days", () => {
    const e = [...full(d(0)), ...minimum(d(1)), ...full(d(2))];
    const s = state(e, d(2));
    expect(s.streak).toBe(3);
    expect(s.fullDays).toBe(2);
    expect(s.minimumDays).toBe(1);
    expect(s.halfCreditDays).toBe(2.5);
  });

  it("earns a freeze every 7 days", () => {
    expect(state(run(range(0, 5)), d(5)).freezes).toBe(0);
    expect(state(run(range(0, 6)), d(6)).freezes).toBe(1);
  });

  it("holds at most 2 freezes", () => {
    const s = state(run(range(0, 27)), d(27));
    expect(s.streak).toBe(28);
    expect(s.freezes).toBe(2);
  });

  it("auto-consumes a freeze on a missed day", () => {
    const e = run([...range(0, 6), ...range(8, 8)]);
    const s = state(e, d(8));
    expect(s.freezes).toBe(0);
    expect(s.streak).toBe(8);
    expect(s.repair).toBeNull();
  });

  it("does not consume a freeze while today is still pending", () => {
    const s = state(run(range(0, 6)), d(7));
    expect(s.freezes).toBe(1);
    expect(s.streak).toBe(7);
  });
});

describe("halving and repair", () => {
  const six = run(range(0, 5));
  const extras = (day: string, n: number) =>
    Array.from({ length: n }, (_, i) => crystal(day, {}, `10:${String(i * 10).padStart(2, "0")}`));
  const repairAt = (day: string): GeodoEvent => ({ type: "repair_used", at: ms(day, "11:00") });

  it("halves the streak after a miss without freeze and keeps the record", () => {
    const s = state(six, d(7), "09:00");
    expect(s.streak).toBe(3);
    expect(s.longestStreak).toBe(6);
  });

  it("rounds down when halving", () => {
    expect(state(run(range(0, 4)), d(6), "09:00").streak).toBe(2);
  });

  it("repairs the halving with two extra crystallizations in the window", () => {
    const e = [...six, ...extras(d(7), 3), repairAt(d(7))];
    const s = state(e, d(7), "12:30");
    expect(s.streak).toBe(6 + 0);
    expect(s.repair).toBeNull();
  });

  it("does not repair with only one extra crystallization", () => {
    const e = [...six, ...extras(d(7), 2), repairAt(d(7))];
    expect(state(e, d(7), "12:30").streak).toBe(3);
  });

  it("does not repair after the 48h window", () => {
    const e = [...six, ...full(d(7)), ...full(d(8)), ...extras(d(9), 3), repairAt(d(9))];
    expect(state(e, d(9), "12:30").streak).toBe(5);
  });

  it("repairs on the last day of the window", () => {
    const e = [...six, ...full(d(7)), ...extras(d(8), 3), repairAt(d(8))];
    expect(state(e, d(8), "12:30").streak).toBe(7);
  });

  it("restores on top of streak days gained since the miss", () => {
    const e = [...six, ...full(d(7)), crystal(d(7), {}, "13:00"), crystal(d(7), {}, "13:10"), { type: "repair_used", at: ms(d(7), "14:00") } as GeodoEvent];
    const s = state(e, d(7), "15:00");
    expect(s.streak).toBe(3 + 1 + 3);
    expect(s.longestStreak).toBe(7);
  });

  it("exposes repair progress", () => {
    const s = state([...six, ...extras(d(7), 2)], d(7), "12:30");
    expect(s.repair).toEqual({
      missedDay: d(6),
      deadlineDay: d(8),
      extraCrystallizations: 1,
      needed: 2,
      streakBeforeMiss: 6,
    });
  });

  it("can only repair once per halving", () => {
    const e = [...six, ...extras(d(7), 5), repairAt(d(7)), { type: "repair_used", at: ms(d(7), "11:05") } as GeodoEvent];
    expect(state(e, d(7), "12:30").streak).toBe(6);
  });
});

describe("rest day", () => {
  const monday = 1;
  it("does not break the streak", () => {
    const e = run([0, 2]);
    const s = state(e, d(2), "12:30", { restWeekday: monday });
    expect(s.streak).toBe(1);
    expect(s.freezes).toBe(0);
  });

  it("does not increment the streak when done on the rest day", () => {
    const e = run([0, 1, 2]);
    const s = state(e, d(2), "12:30", { restWeekday: 2 });
    expect(s.streak).toBe(2);
    expect(s.todayStatus).toBe("full");
  });

  it("reports rest status when nothing done", () => {
    const s = state([], d(0), "20:00", { restWeekday: monday });
    expect(s.todayStatus).toBe("rest");
    expect(s.mood).toBe("open");
  });

  it("rest_day_set event changes the weekday from its date", () => {
    const e: GeodoEvent[] = [
      ...run([0]),
      { type: "rest_day_set", at: ms(d(0)), weekday: 2 },
      ...run([1]),
    ];
    expect(state(e, d(1)).streak).toBe(1);
  });
});

describe("pause", () => {
  it("neither breaks nor increments", () => {
    const e: GeodoEvent[] = [
      ...run(range(0, 2)),
      { type: "pause", at: ms(d(3)), from: d(3), to: d(6) },
      ...run([7]),
    ];
    const s = state(e, d(7));
    expect(s.streak).toBe(4);
  });

  it("is sleeping while paused", () => {
    const e: GeodoEvent[] = [{ type: "pause", at: ms(d(0)), from: d(0), to: d(3) }];
    const s = state(e, d(1));
    expect(s.mood).toBe("sleeping");
    expect(s.todayStatus).toBe("paused");
  });

  it("does not protect days outside the pause", () => {
    const e: GeodoEvent[] = [
      ...run(range(0, 3)),
      { type: "pause", at: ms(d(4)), from: d(4), to: d(5) },
    ];
    expect(state(e, d(7), "09:00").streak).toBe(2);
  });
});

describe("mood", () => {
  const streak3 = run(range(0, 2));
  it("shining when today is done", () => {
    expect(state(run(range(0, 3)), d(3), "20:00").mood).toBe("shining");
  });
  it("open before 18:00 when pending", () => {
    expect(state(streak3, d(3), "17:59").mood).toBe("open");
  });
  it("worried from 18:00 when pending", () => {
    expect(state(streak3, d(3), "18:00").mood).toBe("worried");
  });
  it("curled right after a halving", () => {
    expect(state(streak3, d(4), "09:00").mood).toBe("curled");
  });
  it("leaves curled once the repair window passes", () => {
    expect(state(streak3, d(6), "09:00").mood).toBe("open");
  });
  it("shining wins over curled when today is done", () => {
    expect(state([...streak3, ...full(d(4))], d(4)).mood).toBe("shining");
  });
});

describe("timezones", () => {
  const sp: Partial<Settings> = { timezone: "America/Sao_Paulo" };
  const at = (iso: string): number => Date.parse(iso);

  it("assigns an event to the local day", () => {
    const e: GeodoEvent[] = [
      { type: "reading_session", at: at("2026-03-03T01:00:00Z"), minutes: 10, sourceType: "book", sourceId: "b" },
      { type: "crystallization", at: at("2026-03-03T01:05:00Z"), wordCount: 50, sourceId: "b" },
    ];
    expect(computeState(e, at("2026-03-03T02:00:00Z"), sp).today).toBe("2026-03-02");
    expect(computeState(e, at("2026-03-03T02:00:00Z"), sp).todayStatus).toBe("full");
    expect(computeState(e, at("2026-03-03T02:00:00Z"), { timezone: "UTC" }).today).toBe("2026-03-03");
  });

  it("same instant is one UTC day but two Sao Paulo days", () => {
    const e: GeodoEvent[] = [
      { type: "reading_session", at: at("2026-03-02T23:00:00Z"), minutes: 10, sourceType: "book", sourceId: "b" },
      { type: "crystallization", at: at("2026-03-03T00:30:00Z"), wordCount: 50, sourceId: "b" },
    ];
    const now = at("2026-03-03T02:00:00Z");
    expect(computeState(e, now, { timezone: "UTC" }).todayStatus).toBe("none");
    expect(computeState(e, now, sp).todayStatus).toBe("full");
  });

  it("splits a session across midnight differently per timezone", () => {
    const e: GeodoEvent[] = [
      { type: "reading_session", at: at("2026-03-03T01:00:00Z"), minutes: 10, sourceType: "book", sourceId: "b" },
      { type: "crystallization", at: at("2026-03-03T04:00:00Z"), wordCount: 50, sourceId: "b" },
    ];
    const now = at("2026-03-03T12:00:00Z");
    expect(computeState(e, now, { timezone: "UTC" }).todayStatus).toBe("full");
    expect(computeState(e, now, sp).todayStatus).toBe("none");
  });

  it("uses local hour for the worried threshold", () => {
    const now = at("2026-03-03T20:30:00Z");
    expect(computeState([], now, { timezone: "UTC" }).mood).toBe("worried");
    expect(computeState([], now, sp).mood).toBe("open");
  });

  it("keeps the streak across consecutive local days", () => {
    const e: GeodoEvent[] = [];
    for (const day of ["2026-03-02", "2026-03-03", "2026-03-04"]) {
      e.push(
        { type: "reading_session", at: at(`${day}T23:30:00Z`), minutes: 10, sourceType: "book", sourceId: "b" },
        { type: "crystallization", at: at(`${day}T23:40:00Z`), wordCount: 50, sourceId: "b" },
      );
    }
    expect(computeState(e, at("2026-03-05T02:00:00Z"), sp).streak).toBe(3);
  });
});

describe("determinism", () => {
  it("ignores event order and future events", () => {
    const e = [...full(d(1)), ...full(d(0)), ...full(d(5))];
    const s = state(e, d(1));
    expect(s.streak).toBe(2);
    expect(state([...e].reverse(), d(1))).toEqual(s);
  });
});
