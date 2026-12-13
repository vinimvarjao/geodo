import { computeState } from "@geodo/core";
import { useTranslation } from "@geodo/i18n";
import { Card } from "@geodo/ui";
import { Link } from "react-router";
import { Bolota } from "../../components/bolota";
import { LanguageSwitcher } from "../../components/language-switcher";
import { ThemeSwitcher } from "../../components/theme-switcher";
import { listCards } from "../../data/cards";
import { loadGeodoEvents } from "../../data/events";
import { useLive } from "../../data/live";
import { listReflections } from "../../data/reflections";
import { HabitSettings } from "../habits/habit-settings";
import { BadgesGrid } from "../quests/badges-grid";
import { SyncSection } from "../sync/sync-section";
import { weekBounds, hasWeeklyReview } from "../weekly/week";

const REPO_URL = "https://github.com/vinimvarjao/geodo";
const linkClass = "inline-flex min-h-touch items-center font-semibold text-action underline";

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

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <div className="flex flex-col rounded-2xl bg-sunken p-3">
      <dt className="text-sm text-muted">{label}</dt>
      <dd className="m-0 text-2xl font-bold">{value}</dd>
    </div>
  );
}

export function ProfileScreen() {
  const { t } = useTranslation();
  const data = useLive(loadProfile);
  return (
    <section className="flex flex-col gap-5">
      <h1 className="text-3xl font-bold">{t("profile.title")}</h1>

      <Card className="flex flex-col gap-4">
        <div className="flex items-center gap-3">
          <Bolota state="open" size={96} />
          <h2 className="m-0 text-xl font-bold">{t("profile.stats.title")}</h2>
        </div>
        <dl className="m-0 grid grid-cols-2 gap-3 sm:grid-cols-3">
          <Stat label={t("profile.stats.level")} value={data?.state.level.level ?? 1} />
          <Stat label={t("profile.stats.xp")} value={data?.state.totalXp ?? 0} />
          <Stat label={t("profile.stats.streak")} value={data?.state.longestStreak ?? 0} />
          <Stat label={t("profile.stats.crystals")} value={data?.crystals ?? 0} />
          <Stat label={t("profile.stats.cards")} value={data?.cards ?? 0} />
        </dl>
      </Card>

      <Card className="flex flex-col gap-2" aria-labelledby="profile-weekly">
        <h2 id="profile-weekly" className="m-0 text-xl font-bold">
          {t("profile.weekly.title")}
        </h2>
        <p className="m-0 text-muted">{data?.reviewDone ? t("profile.weekly.done") : t("profile.weekly.body")}</p>
        {!data?.reviewDone && (
          <Link to="/weekly" className={linkClass}>
            {t("profile.weekly.open")}
          </Link>
        )}
      </Card>

      <Card aria-labelledby="profile-account">
        <h2 id="profile-account" className="sr-only">
          {t("profile.account")}
        </h2>
        <SyncSection />
      </Card>

      <Card className="flex flex-col gap-3" aria-labelledby="profile-habits">
        <h2 id="profile-habits" className="m-0 text-xl font-bold">
          {t("profile.habits")}
        </h2>
        <HabitSettings />
      </Card>

      <section className="flex flex-col gap-3" aria-labelledby="profile-badges">
        <h2 id="profile-badges" className="m-0 text-xl font-bold">
          {t("profile.badges")}
        </h2>
        <BadgesGrid />
      </section>

      <Card className="flex flex-col gap-2" aria-labelledby="profile-connector">
        <h2 id="profile-connector" className="m-0 text-xl font-bold">
          {t("profile.connector.title")}
        </h2>
        <p className="m-0 text-muted">{t("profile.connector.body")}</p>
        <Link to="/profile/connector" className={linkClass}>
          {t("profile.connector.open")}
        </Link>
      </Card>

      <Card className="flex flex-col gap-5" aria-labelledby="profile-appearance">
        <h2 id="profile-appearance" className="m-0 text-xl font-bold">
          {t("profile.appearance")}
        </h2>
        <ThemeSwitcher />
        <LanguageSwitcher />
      </Card>

      <Card className="flex flex-col gap-1" aria-labelledby="profile-about">
        <h2 id="profile-about" className="m-0 text-xl font-bold">
          {t("profile.about.title")}
        </h2>
        <p className="m-0 text-muted">{t("profile.about.version", { version: __APP_VERSION__ })}</p>
        <a href={`${REPO_URL}/blob/main/LICENSE`} target="_blank" rel="noreferrer" className={linkClass}>
          {t("profile.about.license")}
        </a>
        <a href={REPO_URL} target="_blank" rel="noreferrer" className={linkClass}>
          {t("profile.about.source")}
        </a>
      </Card>
    </section>
  );
}
