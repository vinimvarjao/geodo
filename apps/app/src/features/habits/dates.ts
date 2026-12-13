const DAY_MS = 86_400_000;

export function dayNumber(day: string): number {
  const [y, m, d] = day.split("-").map(Number) as [number, number, number];
  return Math.round(Date.UTC(y, m - 1, d) / DAY_MS);
}

export function addDays(day: string, n: number): string {
  return new Date((dayNumber(day) + n) * DAY_MS).toISOString().slice(0, 10);
}

/** 0 = Sunday … 6 = Saturday, matching `Settings.restWeekday`. */
export function weekdayOf(day: string): number {
  return (((dayNumber(day) + 4) % 7) + 7) % 7;
}

interface Parts {
  day: string;
  hour: number;
  minute: number;
}

const formatters = new Map<string, Intl.DateTimeFormat>();

function partsAt(ms: number, timezone: string): Parts {
  let f = formatters.get(timezone);
  if (!f) {
    f = new Intl.DateTimeFormat("en-CA", {
      timeZone: timezone,
      hourCycle: "h23",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
    });
    formatters.set(timezone, f);
  }
  const p: Record<string, string> = {};
  for (const x of f.formatToParts(ms)) p[x.type] = x.value;
  return { day: `${p.year}-${p.month}-${p.day}`, hour: Number(p.hour), minute: Number(p.minute) };
}

/** Epoch milliseconds of a wall-clock time (`HH:mm`) on a local day in the given timezone. */
export function zonedTimeToMs(day: string, time: string, timezone: string): number {
  const [h, m] = time.split(":").map(Number) as [number, number];
  const wall = dayNumber(day) * DAY_MS + (h * 60 + m) * 60_000;
  let guess = wall;
  for (let i = 0; i < 3; i++) {
    const p = partsAt(guess, timezone);
    const shown = dayNumber(p.day) * DAY_MS + (p.hour * 60 + p.minute) * 60_000;
    const diff = wall - shown;
    if (diff === 0) break;
    guess += diff;
  }
  return guess;
}

export function localDayOf(ms: number, timezone: string): string {
  return partsAt(ms, timezone).day;
}
