import { getSetting, setSetting } from "../../data/settings";
import { sanitizePrefs, type ReminderPrefs } from "./scheduler";

export const REMINDERS_KEY = "habits:reminders";

export async function loadReminderPrefs(): Promise<ReminderPrefs> {
  return sanitizePrefs(await getSetting<unknown>(REMINDERS_KEY));
}

export async function saveReminderPrefs(prefs: ReminderPrefs): Promise<void> {
  await setSetting(REMINDERS_KEY, sanitizePrefs(prefs));
}
