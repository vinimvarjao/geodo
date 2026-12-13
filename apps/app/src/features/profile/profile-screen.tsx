import { computeState } from "@geodo/core";
import { useTranslation } from "@geodo/i18n";
import { cn } from "@geodo/ui";
import { CalendarCheck, CaretRight, Cloud, Newspaper, Palette, Plugs, Timer } from "@phosphor-icons/react";
import { Link } from "react-router";
import { Bolota } from "../../components/bolota";
import { RowIcon, SettingsGroup, SettingsLink } from "../../components/settings";
import { useTheme } from "../../lib/theme";
import { listCards } from "../../data/cards";
import { loadGeodoEvents } from "../../data/events";
import { useLive } from "../../data/live";
import { listReflections } from "../../data/reflections";
import { getAccount } from "../auth/session";
import { BubbleCard } from "../news/bubble-card";
import { loadReminderPrefs } from "../habits/prefs";
import { BadgesRow } from "../quests/badges-grid";
import { useSyncState } from "../sync/sync-store";
import { weekBounds, hasWeeklyReview } from "../weekly/week";
import { accountValue, remindersValue, type Translate } from "./row-values";

const REPO_URL = "https://github.com/vinimvarjao/geodo";
const footerLink = "inline-flex min-h-touch items-center px-2 underline";

function timezone(): string {
  return Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
}

async function loadProfile() {
  const now = Date.now();
  const tz = timezone();
  const events = await loadGeodoEvents();
  const state = computeState(events, now, { timezone: tz });
  const crystals = (await listReflections("crystallized")).length;
  const cards = (await listCards()).length;
  return { state, crystals, cards, reviewDone: hasWeeklyReview(events, now, tz), week: weekBounds(now, tz).key };
}

function Stat({ label, value, sub }: { label: string; value: number; sub?: string }) {
  return (
    <div className="flex min-w-0 flex-1 flex-col items-center px-1 py-3 text-center">
      <dd className="m-0 text-xl leading-6 font-bold">{value}</dd>
      <dt className="truncate text-xs text-muted">{label}</dt>
      {sub && <span className="truncate text-xs text-accent-text">{sub}</span>}
    </div>
  );
}

export function ProfileScreen() {
  const { t, i18n } = useTranslation();
  const lang = i18n.resolvedLanguage ?? "pt-BR";
  const tt: Translate = (key, options) => t(key as never, options as never) as unknown as string;
  const data = useLive(loadProfile);
  const reminders = useLive(loadReminderPrefs);
  const sync = useSyncState();
  const account = getAccount();
  const { preference } = useTheme();

  const level = data?.state.level;
  const pct = level ? Math.min(100, Math.round((level.xpIntoLevel / Math.max(1, level.xpForNextLevel)) * 100)) : 0;
  const themeLabel = t(`settings.theme${preference === "system" ? "System" : preference === "light" ? "Light" : preference === "dark" ? "Dark" : "Sepia"}`);
  const language = lang.startsWith("en") ? t("settings.languageEn") : t("settings.languagePt");

  return (
    <section className="flex flex-col gap-5">
      <h1 className="sr-only">{t("profile.title")}</h1>

      <div className="flex items-center gap-4 rounded-card border border-line bg-surface p-4 shadow-sm">
        <Bolota state={data?.state.mood ?? "open"} size={72} className="shrink-0" />
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <p className="m-0 text-xl leading-6 font-bold">{t("profile.levelN", { level: level?.level ?? 1 })}</p>
          <div
            role="progressbar"
            aria-label={t("profile.levelN", { level: level?.level ?? 1 })}
            aria-valuemin={0}
            aria-valuemax={level?.xpForNextLevel ?? 100}
            aria-valuenow={level?.xpIntoLevel ?? 0}
            className="h-2 overflow-hidden rounded-full bg-sunken"
          >
            <div className="h-full rounded-full bg-action" style={{ width: `${pct}%` }} />
          </div>
          <p className="m-0 text-xs text-muted">
            {t("profile.xpProgress", { current: level?.xpIntoLevel ?? 0, next: level?.xpForNextLevel ?? 0 })}
          </p>
          <p className="m-0 truncate text-sm text-muted">{account?.email ?? t("profile.localOnly")}</p>
        </div>
      </div>

      <dl className="m-0 flex divide-x divide-line rounded-card border border-line bg-surface shadow-sm">
        <Stat
          label={t("profile.currentStreak")}
          value={data?.state.streak ?? 0}
          sub={t("profile.streakRecord", { count: data?.state.longestStreak ?? 0 })}
        />
        <Stat label={t("profile.stats.crystals")} value={data?.crystals ?? 0} />
        <Stat label={t("profile.stats.cards")} value={data?.cards ?? 0} />
        <Stat label={t("profile.stats.xp")} value={data?.state.totalXp ?? 0} />
      </dl>

      <section className="flex flex-col gap-2" aria-labelledby="profile-badges">
        <div className="flex items-center justify-between px-1">
          <h2 id="profile-badges" className="m-0 text-sm font-bold tracking-wide text-muted uppercase">
            {t("profile.badges")}
          </h2>
          <Link to="/profile/badges" className="inline-flex min-h-touch items-center text-sm font-semibold text-action">
            {t("profile.badgesAll")}
          </Link>
        </div>
        <BadgesRow />
      </section>

      <Link
        to="/weekly"
        className={cn(
          "flex min-h-16 items-center gap-3 rounded-card border p-4 text-fg no-underline shadow-sm active:brightness-95",
          data?.reviewDone ? "border-line bg-surface" : "border-accent bg-surface",
        )}
      >
        <RowIcon icon={CalendarCheck} tone="accent" />
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="font-semibold">{t("profile.weekly.title")}</span>
          <span className="text-sm text-muted">{data?.reviewDone ? t("profile.weeklyDone") : t("profile.weeklyOpen")}</span>
        </span>
        <CaretRight size={18} className="shrink-0 text-muted" aria-hidden="true" />
      </Link>

      <BubbleCard />

      <SettingsGroup>
        <SettingsLink to="/news/sources" icon={Newspaper} title={t("profile.newsRow.title")} value={t("profile.newsRow.value")} />
        <SettingsLink
          to="/profile/account"
          icon={Cloud}
          title={t("profile.account")}
          value={accountValue(tt, sync, Date.now(), lang)}
        />
        <SettingsLink
          to="/profile/habits"
          icon={Timer}
          title={t("habits.title")}
          value={reminders ? remindersValue(tt, reminders) : undefined}
        />
        <SettingsLink
          to="/profile/connector"
          icon={Plugs}
          title={t("profile.connector.title")}
          value={sync.signedIn ? t("profile.rows.connectorReady") : t("profile.rows.connectorNeedsAccount")}
        />
        <SettingsLink
          to="/profile/appearance"
          icon={Palette}
          title={t("profile.appearance")}
          value={t("profile.rows.appearance", { theme: themeLabel, language })}
        />
      </SettingsGroup>

      <footer className="flex flex-wrap items-center justify-center text-sm text-muted">
        <span className="px-2">{t("profile.footer.version", { version: __APP_VERSION__ })}</span>
        <span aria-hidden="true">·</span>
        <a href={`${REPO_URL}/blob/main/LICENSE`} target="_blank" rel="noreferrer" className={footerLink}>
          {t("profile.footer.license")}
        </a>
        <span aria-hidden="true">·</span>
        <a href={REPO_URL} target="_blank" rel="noreferrer" className={footerLink}>
          {t("profile.footer.source")}
        </a>
      </footer>
    </section>
  );
}
