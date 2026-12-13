import { describe, expect, it } from "vitest";
import { completedQuests, computeQuests, computeState, dailyQuestsFor, type GeodoEvent } from "./index.js";
import { addDays } from "./time.js";

const ms = (day: string, hm = "12:00") => Date.parse(`${day}T${hm}:00Z`);
const MON = "2026-03-02";
const crystal = (day: string, extra: Partial<Extract<GeodoEvent, { type: "crystallization" }>> = {}, hm = "12:05"): GeodoEvent => ({
  type: "crystallization", at: ms(day, hm), wordCount: 50, sourceId: "s1", ...extra,
});
const review = (day: string, n: number): GeodoEvent[] =>
  Array.from({ length: n }, (_, i) => ({ type: "review", at: ms(day, "10:00") + i, cardId: `c${i}`, rating: 3 }) as GeodoEvent);
const read = (day: string, minutes: number): GeodoEvent => ({
  type: "reading_session", at: ms(day, "09:00"), minutes, sourceType: "book", sourceId: "b",
});
const find = (qs: ReturnType<typeof computeQuests>, id: string) => qs.find((q) => q.id === id);

describe("quest set and rotation", () => {
  it("returns 2 daily, 3 weekly and 2 monthly quests", () => {
    const qs = computeQuests([], ms(MON));
    expect(qs.filter((q) => q.period === "daily")).toHaveLength(2);
    expect(qs.filter((q) => q.period === "weekly")).toHaveLength(3);
    expect(qs.filter((q) => q.period === "monthly")).toHaveLength(2);
    expect(qs.every((q) => !q.done && q.progress === 0)).toBe(true);
  });

  it("rotates daily quests deterministically and covers all three over three days", () => {
    const ids = (d: string) => dailyQuestsFor(d).map((q) => q.id);
    expect(ids(MON)).toEqual(ids(MON));
    const seen = new Set([0, 1, 2].flatMap((i) => ids(addDays(MON, i))));
    expect(seen.size).toBe(3);
    expect(ids(MON)).not.toEqual(ids(addDays(MON, 1)));
  });
});

describe("daily quests", () => {
  const day = (offset: number) => addDays(MON, offset);
  const pick = (id: string) => {
    for (let i = 0; i < 3; i++) if (dailyQuestsFor(day(i)).some((q) => q.id === id)) return day(i);
    throw new Error("unreachable");
  };

  it("feynman completes with a feynman crystallization", () => {
    const d = pick("daily_feynman");
    expect(find(computeQuests([crystal(d)], ms(d)), "daily_feynman")?.done).toBe(false);
    const q = find(computeQuests([crystal(d, { feynman: true })], ms(d, "13:00")), "daily_feynman");
    expect(q).toMatchObject({ done: true, progress: 1, target: 1, xp: 25, periodKey: d });
  });

  it("speak needs 60 seconds of audio", () => {
    const d = pick("daily_speak");
    expect(find(computeQuests([crystal(d, { audioSeconds: 59 })], ms(d, "13:00")), "daily_speak")?.done).toBe(false);
    expect(find(computeQuests([crystal(d, { audioSeconds: 60 })], ms(d, "13:00")), "daily_speak")?.done).toBe(true);
  });

  it("review needs 10 cards and caps displayed progress", () => {
    const d = pick("daily_review");
    expect(find(computeQuests(review(d, 9), ms(d, "13:00")), "daily_review")).toMatchObject({ progress: 9, done: false });
    expect(find(computeQuests(review(d, 14), ms(d, "13:00")), "daily_review")).toMatchObject({ progress: 10, done: true });
  });

  it("resets at local midnight in the configured timezone", () => {
    const d = pick("daily_review");
    // 23:30 local in Sao Paulo (UTC-3) is 02:30Z next day
    const evs = review(d, 10).map((e) => ({ ...e, at: Date.parse(`${addDays(d, 1)}T02:30:00Z`) }));
    const sp = { timezone: "America/Sao_Paulo" };
    const same = computeQuests(evs, Date.parse(`${addDays(d, 1)}T02:50:00Z`), sp);
    expect(same.find((q) => q.id === "daily_review")).toMatchObject({ done: true, periodKey: d });
    const next = computeQuests(evs, Date.parse(`${addDays(d, 1)}T04:00:00Z`), sp);
    expect(next.every((q) => q.period !== "daily" || q.progress === 0)).toBe(true);
    const utc = computeQuests(evs, Date.parse(`${addDays(d, 1)}T03:00:00Z`));
    expect(utc[0]?.periodKey).toBe(addDays(d, 1));
  });

  it("ignores events after now", () => {
    const d = pick("daily_feynman");
    const q = find(computeQuests([crystal(d, { feynman: true }, "20:00")], ms(d, "10:00")), "daily_feynman");
    expect(q?.done).toBe(false);
  });
});

describe("weekly quests", () => {
  it("counts distinct sources only", () => {
    const evs = [crystal(MON, { sourceId: "a" }), crystal(MON, { sourceId: "a" }, "13:00"), crystal(addDays(MON, 1), { sourceId: "b" })];
    expect(find(computeQuests(evs, ms(addDays(MON, 2))), "weekly_sources")).toMatchObject({ progress: 2, done: false, xp: 80 });
    evs.push(crystal(addDays(MON, 6), { sourceId: "c" }));
    expect(find(computeQuests(evs, ms(addDays(MON, 6), "23:00")), "weekly_sources")?.done).toBe(true);
  });

  it("week runs Monday to Sunday and resets on Monday", () => {
    const sun = addDays(MON, 6);
    const evs = [crystal(sun, { sourceId: "a" }), crystal(sun, { sourceId: "b" }, "13:00"), crystal(sun, { sourceId: "c" }, "14:00")];
    expect(find(computeQuests(evs, ms(sun, "23:59")), "weekly_sources")?.done).toBe(true);
    const nextMon = computeQuests(evs, ms(addDays(MON, 7), "00:01"));
    expect(find(nextMon, "weekly_sources")).toMatchObject({ progress: 0, periodKey: addDays(MON, 7) });
  });

  it("counts five full days", () => {
    const evs = [0, 1, 2, 3].flatMap((i) => [read(addDays(MON, i), 10), crystal(addDays(MON, i))]);
    const at = ms(addDays(MON, 4), "13:00");
    expect(find(computeQuests(evs, at), "weekly_full_days")).toMatchObject({ progress: 4, done: false });
    evs.push(read(addDays(MON, 4), 10), crystal(addDays(MON, 4)));
    expect(find(computeQuests(evs, at), "weekly_full_days")?.done).toBe(true);
  });

  it("minimum days do not count as complete days", () => {
    const evs = [0, 1, 2, 3, 4].flatMap((i) => [read(addDays(MON, i), 3), crystal(addDays(MON, i), { wordCount: 5 })]);
    expect(find(computeQuests(evs, ms(addDays(MON, 4), "23:00")), "weekly_full_days")?.progress).toBe(0);
  });

  it("weekly review quest", () => {
    const evs: GeodoEvent[] = [{ type: "weekly_review", at: ms(addDays(MON, 3)) }];
    expect(find(computeQuests(evs, ms(addDays(MON, 4))), "weekly_review")).toMatchObject({ done: true, xp: 60 });
  });
});

describe("monthly quests", () => {
  it("needs a 300+ word synthesis", () => {
    expect(find(computeQuests([crystal(MON, { wordCount: 299 })], ms(MON, "13:00")), "monthly_synthesis")?.done).toBe(false);
    expect(find(computeQuests([crystal(MON, { wordCount: 300 })], ms(MON, "13:00")), "monthly_synthesis")).toMatchObject({ done: true, xp: 150, periodKey: "2026-03" });
  });

  it("counts 20 crystallizations within the month only", () => {
    const evs = Array.from({ length: 20 }, (_, i) => crystal(addDays("2026-03-01", i % 20), {}, "12:05"));
    expect(find(computeQuests(evs, ms("2026-03-25")), "monthly_crystals")).toMatchObject({ done: true, xp: 200 });
    expect(find(computeQuests(evs, ms("2026-04-01")), "monthly_crystals")).toMatchObject({ progress: 0, periodKey: "2026-04" });
  });

  it("month boundary respects the timezone", () => {
    const at = Date.parse("2026-04-01T01:00:00Z"); // still March 31 in Sao Paulo
    const evs = [crystal(MON, { wordCount: 1 })].map((e) => ({ ...e, at }));
    const sp = computeQuests(evs, at, { timezone: "America/Sao_Paulo" });
    expect(sp.find((q) => q.id === "monthly_crystals")?.periodKey).toBe("2026-03");
    expect(computeQuests(evs, at).find((q) => q.id === "monthly_crystals")?.periodKey).toBe("2026-04");
  });
});

describe("xp integration", () => {
  it("adds quest xp outside the daily cap and records the completion day", () => {
    const evs: GeodoEvent[] = [
      read(MON, 600),
      crystal(MON),
      { type: "weekly_review", at: ms(addDays(MON, 2)) },
    ];
    const onMon = computeState(evs, ms(MON, "13:00"));
    expect(onMon.questXp).toBe(completedQuests(evs, ms(MON, "13:00")).reduce((n, q) => n + q.xp, 0));
    const wed = computeState(evs, ms(addDays(MON, 2), "13:00"));
    const wedQuests = completedQuests(evs, ms(addDays(MON, 2), "13:00"));
    expect(wedQuests.find((q) => q.id === "weekly_review")?.day).toBe(addDays(MON, 2));
    expect(wed.todayXp).toBe(100 + 60 + wedQuests.filter((q) => q.day === wed.today).reduce((n, q) => n + q.xp - (q.id === "weekly_review" ? 60 : 0), 0));
    expect(wed.totalXp).toBe(200 + 100 + wed.questXp);
  });

  it("weekly quest completed on Wednesday does not add to Monday's xp", () => {
    const evs: GeodoEvent[] = [{ type: "weekly_review", at: ms(addDays(MON, 2)) }];
    const q = completedQuests(evs, ms(addDays(MON, 3)));
    expect(q.filter((x) => x.id === "weekly_review")).toHaveLength(1);
    expect(computeState(evs, ms(addDays(MON, 3))).todayXp).toBe(0 + 0);
  });

  it("does not double count a quest when more events arrive after completion", () => {
    const base: GeodoEvent[] = [{ type: "weekly_review", at: ms(MON) }];
    const more: GeodoEvent[] = [...base, { type: "weekly_review", at: ms(MON, "13:00") }];
    const now = ms(MON, "14:00");
    expect(computeState(more, now).questXp).toBe(computeState(base, now).questXp);
  });

  it("quest xp counts toward weeklyXp for the completion week only", () => {
    const evs: GeodoEvent[] = [{ type: "weekly_review", at: ms(MON) }];
    const same = computeState(evs, ms(addDays(MON, 2)));
    expect(same.weeklyXp).toBe(160);
    const next = computeState(evs, ms(addDays(MON, 8)));
    expect(next.weeklyXp).toBe(0);
    expect(next.questXp).toBe(60);
    expect(next.totalXp).toBe(160);
  });
});
