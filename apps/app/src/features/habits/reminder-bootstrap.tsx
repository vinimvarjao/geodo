import { useTranslation } from "@geodo/i18n";
import { liveQuery } from "dexie";
import { useEffect, useRef } from "react";
import { db } from "../../data/db";
import { markActive, remindersSupported, syncReminders, type Translate } from "./notifications";

/** Keeps the scheduled reminders in line with events and settings while the app runs. */
export function ReminderBootstrap(): null {
  const { t, i18n } = useTranslation();
  const tRef = useRef<Translate>((key, options) => String(t(key as never, options as never)));
  tRef.current = (key, options) => String(t(key as never, options as never));
  const lang = i18n.resolvedLanguage;

  useEffect(() => {
    if (!remindersSupported()) return;
    let timer: number | undefined;
    const run = (): void => {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => {
        syncReminders(tRef.current).catch((e: unknown) => console.error(e));
      }, 400);
    };
    const sub = liveQuery(async () => [await db.events.count(), await db.settings.where("key").startsWith("habits:").toArray()]).subscribe({
      next: run,
      error: (e) => console.error(e),
    });
    const onVisibility = (): void => {
      if (document.visibilityState === "visible") run();
      else markActive();
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      window.clearTimeout(timer);
      sub.unsubscribe();
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [lang]);

  return null;
}
