import type { SyncStatus } from "../sync/sync-store";

export type Translate = (key: string, options?: Record<string, unknown>) => string;

/** "2 min ago" style label in the given language. */
export function formatRelative(at: number, now: number, lang: string): string {
  const diffSec = Math.round((at - now) / 1000);
  const abs = Math.abs(diffSec);
  const rtf = new Intl.RelativeTimeFormat(lang, { numeric: "auto" });
  if (abs < 45) return rtf.format(0, "second");
  if (abs < 3600) return rtf.format(Math.round(diffSec / 60), "minute");
  if (abs < 86400) return rtf.format(Math.round(diffSec / 3600), "hour");
  return rtf.format(Math.round(diffSec / 86400), "day");
}

export function accountValue(
  t: Translate,
  s: { signedIn: boolean; status: SyncStatus; lastSyncedAt: number | null },
  now: number,
  lang: string,
): string {
  if (!s.signedIn) return t("profile.localOnly");
  if (s.status === "syncing") return t("profile.rows.syncing");
  if (s.status === "offline") return t("profile.rows.offline");
  if (s.status === "error") return t("profile.rows.error");
  if (s.lastSyncedAt === null) return t("profile.rows.syncedNever");
  return t("profile.rows.synced", { time: formatRelative(s.lastSyncedAt, now, lang) });
}

export function remindersValue(
  t: Translate,
  p: { enabled: boolean; time: string; secondEnabled: boolean; secondTime: string },
): string {
  if (!p.enabled) return t("profile.rows.remindersOff");
  if (p.secondEnabled) return t("profile.rows.remindersTwo", { first: p.time, second: p.secondTime });
  return t("profile.rows.remindersAt", { time: p.time });
}
