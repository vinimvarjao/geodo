import { Capacitor } from "@capacitor/core";
import { LocalNotifications } from "@capacitor/local-notifications";
import { loadGeodoState } from "../../data/geodo-state";
import { loadReminderPrefs } from "./prefs";
import {
  countIgnored,
  MAX_IGNORED,
  pausesFromEvents,
  planReminders,
  restResolver,
  type PlannedReminder,
} from "./scheduler";

export const CHANNEL_ID = "reminders";
const PLAN_KEY = "geodo.habits.plan";
const ACTIVE_KEY = "geodo.habits.lastActive";
const STOPPED_KEY = "geodo.habits.autoStopped";
const VARIANTS = 3;

export type Translate = (key: string, options?: Record<string, unknown>) => string;

export type PermissionState = "granted" | "denied" | "prompt";

export function remindersSupported(): boolean {
  return Capacitor.isNativePlatform();
}

function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

export function markActive(now: number = Date.now()): void {
  try {
    localStorage.setItem(ACTIVE_KEY, String(now));
  } catch {
    /* storage unavailable */
  }
}

export function wasAutoStopped(): boolean {
  return readJson<boolean>(STOPPED_KEY, false);
}

export function clearAutoStopped(): void {
  try {
    localStorage.removeItem(STOPPED_KEY);
  } catch {
    /* storage unavailable */
  }
}

export async function reminderPermission(): Promise<PermissionState> {
  if (!remindersSupported()) return "denied";
  const { display } = await LocalNotifications.checkPermissions();
  if (display === "granted") return "granted";
  return display === "denied" ? "denied" : "prompt";
}

/** Asks Android for notification permission; call only after the user turns reminders on. */
export async function requestReminderPermission(): Promise<PermissionState> {
  if (!remindersSupported()) return "denied";
  const { display } = await LocalNotifications.requestPermissions();
  return display === "granted" ? "granted" : "denied";
}

export function buildMessage(t: Translate, reminder: PlannedReminder, intention: string): { title: string; body: string } {
  const n = (reminder.variant % VARIANTS) + 1;
  const base = t(`habits.notify.${reminder.kind}${n}`);
  const trigger = intention.trim();
  return {
    title: t("habits.notify.title"),
    body: trigger ? `${base} ${t("habits.notify.intentionLine", { trigger })}` : base,
  };
}

async function cancelAll(): Promise<void> {
  const { notifications } = await LocalNotifications.getPending();
  if (notifications.length > 0) await LocalNotifications.cancel({ notifications: notifications.map((n) => ({ id: n.id })) });
}

/**
 * Rebuilds the scheduled reminders from the current state. Safe to call often: it cancels what was
 * pending and schedules the next batch, skipping done, rest and paused days.
 */
export async function syncReminders(t: Translate, now: number = Date.now()): Promise<void> {
  if (!remindersSupported()) return;

  const lastActive = Number(readJson<number>(ACTIVE_KEY, 0));
  const previous = readJson<{ at: number }[]>(PLAN_KEY, []);
  const ignored = countIgnored(
    previous.filter((p) => p.at > lastActive),
    now,
  );
  if (ignored >= MAX_IGNORED) {
    try {
      localStorage.setItem(STOPPED_KEY, "true");
    } catch {
      /* storage unavailable */
    }
  }
  markActive(now);

  const prefs = await loadReminderPrefs();
  const { state, events, settings } = await loadGeodoState(now);
  const timezone = settings.timezone ?? "UTC";
  const permitted = (await reminderPermission()) === "granted";
  const plan = permitted
    ? planReminders({
        now,
        timezone,
        prefs,
        todayStatus: state.todayStatus,
        worriedFromHour: settings.worriedFromHour ?? 18,
        restWeekdayOn: restResolver(events, timezone, settings.restWeekday ?? null),
        pauses: pausesFromEvents(events),
        repairDeadlineDay: state.repair?.deadlineDay ?? null,
      })
    : [];

  await cancelAll();
  if (plan.length > 0) {
    await LocalNotifications.createChannel({
      id: CHANNEL_ID,
      name: t("habits.notify.channel"),
      description: t("habits.notify.channelDescription"),
      importance: 3,
    });
    await LocalNotifications.schedule({
      notifications: plan.map((r) => ({
        id: r.id,
        ...buildMessage(t, r, prefs.intention),
        channelId: CHANNEL_ID,
        schedule: { at: new Date(r.at), allowWhileIdle: true },
        isExactNotification: false,
        smallIcon: "ic_stat_geodo",
      })),
    });
  }
  try {
    localStorage.setItem(PLAN_KEY, JSON.stringify(plan.map((p) => ({ id: p.id, at: p.at }))));
  } catch {
    /* storage unavailable */
  }
}
