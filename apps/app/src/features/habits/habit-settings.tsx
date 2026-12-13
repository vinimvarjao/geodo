import { useTranslation } from "@geodo/i18n";
import { Button, Card, CardTitle } from "@geodo/ui";
import { useEffect, useId, useState, type ReactElement, type ReactNode } from "react";
import { appendEvent } from "../../data/events";
import {
  isValidHour,
  loadPauseResumes,
  PAUSE_RESUMES_KEY,
  useGeodoState,
  WORRIED_HOUR_KEY,
} from "../../data/geodo-state";
import { useLive } from "../../data/live";
import { setSetting } from "../../data/settings";
import { addDays, dayNumber, localDayOf, zonedTimeToMs } from "./dates";
import {
  clearAutoStopped,
  reminderPermission,
  remindersSupported,
  requestReminderPermission,
  wasAutoStopped,
  type PermissionState,
} from "./notifications";
import { loadReminderPrefs, saveReminderPrefs } from "./prefs";
import { DEFAULT_REMINDER_PREFS, restChangeLockedUntil, type ReminderPrefs } from "./scheduler";

const MAX_PAUSE_DAYS = 14;
const inputClass = "min-h-touch rounded-lg border border-line bg-bg px-3 font-normal text-fg";

function Field({ label, htmlFor, children }: { label: string; htmlFor: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={htmlFor} className="font-semibold">
        {label}
      </label>
      {children}
    </div>
  );
}

function Check({ label, checked, onChange }: { label: string; checked: boolean; onChange: (v: boolean) => void }) {
  const id = useId();
  return (
    <div className="flex min-h-touch items-center gap-3">
      <input id={id} type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} className="size-6 accent-[var(--color-action,teal)]" />
      <label htmlFor={id} className="font-semibold">
        {label}
      </label>
    </div>
  );
}

function weekdayNames(lang: string): string[] {
  const f = new Intl.DateTimeFormat(lang, { weekday: "long", timeZone: "UTC" });
  return Array.from({ length: 7 }, (_, i) => f.format(new Date(Date.UTC(2023, 0, 1 + i))));
}

function formatDay(day: string, lang: string): string {
  return new Date(`${day}T12:00:00Z`).toLocaleDateString(lang, { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });
}

function Reminders(): ReactElement {
  const { t } = useTranslation();
  const prefsId = useId();
  const saved = useLive(loadReminderPrefs);
  const [prefs, setPrefs] = useState<ReminderPrefs>(DEFAULT_REMINDER_PREFS);
  const [permission, setPermission] = useState<PermissionState>("prompt");
  const [stopped, setStopped] = useState(false);
  const native = remindersSupported();

  useEffect(() => {
    if (saved) setPrefs(saved);
  }, [saved]);
  useEffect(() => {
    setStopped(wasAutoStopped());
    if (native) void reminderPermission().then(setPermission);
  }, [native]);

  const update = (patch: Partial<ReminderPrefs>): void => {
    const next = { ...prefs, ...patch };
    setPrefs(next);
    void saveReminderPrefs(next);
  };

  const toggle = async (enabled: boolean): Promise<void> => {
    if (enabled && native) {
      const result = permission === "granted" ? "granted" : await requestReminderPermission();
      setPermission(result);
      if (result !== "granted") {
        update({ enabled: true });
        return;
      }
    }
    update({ enabled });
  };

  return (
    <div className="flex flex-col gap-3">
      <CardTitle>{t("habits.reminders.title")}</CardTitle>
      {!native && <p className="m-0 text-muted">{t("habits.reminders.webNote")}</p>}
      {stopped && (
        <div role="status" className="flex flex-col items-start gap-2 rounded-lg bg-sunken p-3">
          <p className="m-0">{t("habits.reminders.autoStopped")}</p>
          <Button
            variant="soft"
            onClick={() => {
              clearAutoStopped();
              setStopped(false);
            }}
          >
            {t("habits.reminders.autoStoppedDismiss")}
          </Button>
        </div>
      )}
      <Check label={t("habits.reminders.toggle")} checked={prefs.enabled} onChange={(v) => void toggle(v)} />
      <p className="m-0 text-sm text-muted">{t("habits.reminders.help")}</p>
      {native && prefs.enabled && permission === "denied" && (
        <p role="alert" className="m-0 text-danger">
          {t("habits.reminders.denied")}
        </p>
      )}
      <Field label={t("habits.reminders.time")} htmlFor={`${prefsId}-t1`}>
        <input id={`${prefsId}-t1`} type="time" value={prefs.time} onChange={(e) => e.target.value && update({ time: e.target.value })} className={inputClass} />
      </Field>
      <Check label={t("habits.reminders.secondToggle")} checked={prefs.secondEnabled} onChange={(v) => update({ secondEnabled: v })} />
      {prefs.secondEnabled && (
        <Field label={t("habits.reminders.secondTime")} htmlFor={`${prefsId}-t2`}>
          <input id={`${prefsId}-t2`} type="time" value={prefs.secondTime} onChange={(e) => e.target.value && update({ secondTime: e.target.value })} className={inputClass} />
        </Field>
      )}
      <Field label={t("habits.reminders.intention")} htmlFor={`${prefsId}-i`}>
        <input
          id={`${prefsId}-i`}
          type="text"
          maxLength={120}
          value={prefs.intention}
          placeholder={t("habits.reminders.intentionPlaceholder")}
          onChange={(e) => setPrefs({ ...prefs, intention: e.target.value })}
          onBlur={() => void saveReminderPrefs(prefs)}
          className={inputClass}
          aria-describedby={`${prefsId}-ih`}
        />
        <span id={`${prefsId}-ih`} className="text-sm text-muted">
          {t("habits.reminders.intentionHelp")}
        </span>
      </Field>
    </div>
  );
}

export function HabitSettings(): ReactElement | null {
  const { t, i18n } = useTranslation();
  const lang = i18n.resolvedLanguage ?? "pt-BR";
  const id = useId();
  const snapshot = useGeodoState();
  const [pauseDays, setPauseDays] = useState(3);
  if (!snapshot) return null;

  const { now, events, settings, state } = snapshot;
  const timezone = settings.timezone ?? "UTC";
  const today = state.today;
  const names = weekdayNames(lang);
  const lockedUntil = restChangeLockedUntil(events, timezone, today);

  let currentRest: number | null = settings.restWeekday ?? null;
  let latest = -1;
  for (const e of events) {
    if (e.type === "rest_day_set" && e.at >= latest) {
      latest = e.at;
      currentRest = e.weekday;
    }
  }

  let activePauseEnd: string | null = null;
  for (const e of events) {
    if (e.type === "pause" && dayNumber(e.from) <= dayNumber(today) && dayNumber(e.to) >= dayNumber(today)) {
      if (!activePauseEnd || dayNumber(e.to) > dayNumber(activePauseEnd)) activePauseEnd = e.to;
    }
  }

  const changeRest = async (value: string): Promise<void> => {
    const weekday = value === "" ? null : Number(value);
    if (weekday === currentRest) return;
    const effectiveFrom = zonedTimeToMs(addDays(localDayOf(now, timezone), 1), "00:00", timezone);
    await appendEvent({ type: "rest_day_set", at: effectiveFrom, weekday });
  };

  const startPause = async (): Promise<void> => {
    const days = Math.min(MAX_PAUSE_DAYS, Math.max(1, Math.round(pauseDays)));
    await appendEvent({ type: "pause", at: Date.now(), from: today, to: addDays(today, days - 1) });
  };

  const resume = async (): Promise<void> => {
    const list = await loadPauseResumes();
    await setSetting(PAUSE_RESUMES_KEY, [...list, { at: Date.now(), day: today }]);
  };

  const hours = Array.from({ length: 12 }, (_, i) => i + 12);
  const worried = isValidHour(settings.worriedFromHour) ? settings.worriedFromHour : 18;

  return (
    <Card className="flex flex-col gap-6">
      <h2 className="m-0 text-xl font-bold">{t("habits.title")}</h2>
      <Reminders />

      <div className="flex flex-col gap-3">
        <CardTitle>{t("habits.rest.title")}</CardTitle>
        <p className="m-0 text-sm text-muted">{t("habits.rest.help")}</p>
        <Field label={t("habits.rest.label")} htmlFor={`${id}-rest`}>
          <select
            id={`${id}-rest`}
            value={currentRest === null ? "" : String(currentRest)}
            disabled={lockedUntil !== null}
            onChange={(e) => void changeRest(e.target.value)}
            className={inputClass}
          >
            <option value="">{t("habits.rest.none")}</option>
            {[1, 2, 3, 4, 5, 6, 0].map((w) => (
              <option key={w} value={w}>
                {names[w]}
              </option>
            ))}
          </select>
        </Field>
        {lockedUntil && <p className="m-0 text-sm text-muted">{t("habits.rest.locked", { date: formatDay(lockedUntil, lang) })}</p>}
      </div>

      <div className="flex flex-col gap-3">
        <CardTitle>{t("habits.pause.title")}</CardTitle>
        <p className="m-0 text-sm text-muted">{t("habits.pause.help")}</p>
        {activePauseEnd ? (
          <>
            <p role="status" className="m-0 font-semibold">
              {t("habits.pause.active", { date: formatDay(activePauseEnd, lang) })}
            </p>
            <Button variant="soft" className="self-start" onClick={() => void resume()}>
              {t("habits.pause.resume")}
            </Button>
          </>
        ) : (
          <>
            <Field label={t("habits.pause.days")} htmlFor={`${id}-pd`}>
              <input
                id={`${id}-pd`}
                type="number"
                inputMode="numeric"
                min={1}
                max={MAX_PAUSE_DAYS}
                value={pauseDays}
                onChange={(e) => setPauseDays(Math.min(MAX_PAUSE_DAYS, Math.max(1, Number(e.target.value) || 1)))}
                className={inputClass}
              />
            </Field>
            <Button variant="soft" className="self-start" onClick={() => void startPause()}>
              {t("habits.pause.start", { count: pauseDays })}
            </Button>
          </>
        )}
      </div>

      <div className="flex flex-col gap-3">
        <CardTitle>{t("habits.worried.title")}</CardTitle>
        <p className="m-0 text-sm text-muted">{t("habits.worried.help")}</p>
        <Field label={t("habits.worried.label")} htmlFor={`${id}-w`}>
          <select id={`${id}-w`} value={worried} onChange={(e) => void setSetting(WORRIED_HOUR_KEY, Number(e.target.value))} className={inputClass}>
            {hours.map((h) => (
              <option key={h} value={h}>
                {t("habits.worried.hour", { hour: h })}
              </option>
            ))}
          </select>
        </Field>
      </div>
    </Card>
  );
}

