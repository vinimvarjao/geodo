/** Lean steps: 0 = left … 4 = right; -1 = not applicable / unknown. */
export type LeanStep = -1 | 0 | 1 | 2 | 3 | 4;

/** Representative bias stored when the user picks a step by hand. */
export type KnownStep = Exclude<LeanStep, -1>;
export const LEAN_CENTERS = [-0.8, -0.4, 0, 0.4, 0.8] as const;

export function leanStep(bias: number | null | undefined): LeanStep {
  if (bias === null || bias === undefined || Number.isNaN(bias)) return -1;
  if (bias < -0.6) return 0;
  if (bias < -0.2) return 1;
  if (bias <= 0.2) return 2;
  if (bias <= 0.6) return 3;
  return 4;
}

export function biasForStep(step: LeanStep): number | null {
  return step === -1 ? null : LEAN_CENTERS[step];
}

/** Position of a bias on a horizontal scale, 0 (left) … 1 (right). */
export function leanPosition(bias: number): number {
  return Math.min(1, Math.max(0, (bias + 1) / 2));
}

const RELATIVE_UNITS: [Intl.RelativeTimeFormatUnit, number][] = [
  ["day", 86_400],
  ["hour", 3_600],
  ["minute", 60],
];

/** Short localized "time ago"; falls back to a date after a week. */
export function timeAgo(date: string | number | Date, now: number, locale: string): string {
  const at = new Date(date).getTime();
  if (Number.isNaN(at)) return "";
  const seconds = Math.round((at - now) / 1000);
  const abs = Math.abs(seconds);
  const rtf = new Intl.RelativeTimeFormat(locale, { numeric: "auto", style: "narrow" });
  if (abs < 45) return rtf.format(0, "second");
  if (abs > 7 * 86_400) {
    return new Intl.DateTimeFormat(locale, { day: "numeric", month: "short", ...(abs > 300 * 86_400 ? { year: "numeric" } : {}) }).format(at);
  }
  for (const [unit, size] of RELATIVE_UNITS) {
    if (abs >= size || unit === "minute") return rtf.format(Math.round(seconds / size), unit);
  }
  return rtf.format(0, "second");
}

/** 75 -> "1:15", 3725 -> "1:02:05". */
export function formatDuration(totalSeconds: number): string {
  const s = Math.max(0, Math.round(totalSeconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = String(s % 60).padStart(2, "0");
  return h > 0 ? `${h}:${String(m).padStart(2, "0")}:${sec}` : `${m}:${sec}`;
}

/** Reading minutes at ~220 wpm, at least 1. */
export function readMinutes(wordCount: number | null): number | null {
  return wordCount && wordCount > 0 ? Math.max(1, Math.round(wordCount / 220)) : null;
}

/** Normalized variety (0..1) of an entropy in bits given the number of categories. */
export function entropyLevel(bits: number, categories: number): "high" | "mid" | "low" {
  const max = Math.log2(Math.max(2, categories));
  const ratio = Math.min(1, Math.max(0, bits / max));
  return ratio >= 0.75 ? "high" : ratio >= 0.45 ? "mid" : "low";
}
