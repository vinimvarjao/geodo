import { computeState, localDay, type GeodoState, type Mood } from "@geodo/core";
import { useTranslation } from "@geodo/i18n";
import { buttonVariants, Card, CardTitle, ProgressRing } from "@geodo/ui";
import { Link } from "react-router";
import { Bolota, type BolotaState } from "../../components/bolota";
import { bookProgressMap } from "../../data/books";
import { countDueCards, currentShine, listCards } from "../../data/cards";
import { db } from "../../data/db";
import { loadGeodoEvents } from "../../data/events";
import { useLive } from "../../data/live";
import { BookCover } from "../library/book-cover";

const DAILY_GOAL_MINUTES = 10;
const moodToBolota: Record<Mood, BolotaState> = {
  shining: "shining",
  open: "open",
  worried: "worried",
  curled: "curled",
  sleeping: "sleeping",
};

async function loadToday() {
  const now = Date.now();
  const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
  const events = await loadGeodoEvents();
  const state: GeodoState = computeState(events, now, { timezone });
  const today = localDay(now, timezone);
  let minutes = 0;
  for (const e of events) {
    if (e.type === "reading_session" && localDay(e.at, timezone) === today) minutes += e.minutes;
  }
  const books = (await db.books.toArray()).filter((b) => !b.deletedAt && b.lastOpenedAt);
  const last = books.sort((a, b) => (b.lastOpenedAt ?? 0) - (a.lastOpenedAt ?? 0))[0];
  const progress = last ? ((await bookProgressMap()).get(last.id) ?? 0) : 0;
  const due = await countDueCards(now);
  const hasCards = (await listCards()).length > 0;
  const shine = await currentShine(now);
  return { state, minutes, last, progress, due, hasCards, shine };
}

export function TodayScreen() {
  const { t } = useTranslation();
  const data = useLive(loadToday);
  const state = data?.state;
  const minutes = data?.minutes ?? 0;
  const percent = Math.min(100, Math.round((minutes / DAILY_GOAL_MINUTES) * 100));
  const crystalKey =
    state?.todayStatus === "rest"
      ? "crystalRest"
      : state?.todayStatus === "paused"
        ? "crystalPaused"
        : state?.todayStatus === "full" || state?.todayStatus === "minimum"
          ? "crystalDone"
          : "crystalPending";

  return (
    <section className="flex flex-col gap-5">
      <h1 className="text-3xl font-bold">{t("today.title")}</h1>
      <Card className="flex flex-col items-center gap-3 text-center">
        <Bolota state={state ? moodToBolota[state.mood] : "curled"} shine={data?.hasCards ? data.shine : undefined} />
        <p className="m-0 text-muted">{t("today.subtitle")}</p>
      </Card>

      <Card className="flex items-center gap-5">
        <ProgressRing value={percent} tone="accent" size={112} label={t("today.ringLabel")}>
          <span className="text-center text-sm font-bold leading-tight">
            {t("today.ringValue", { minutes, goal: DAILY_GOAL_MINUTES })}
          </span>
        </ProgressRing>
        <div className="flex flex-col gap-1">
          <CardTitle>{t("today.minutesToday")}</CardTitle>
          <p className="m-0 text-2xl font-bold">{t("today.streakDays", { count: state?.streak ?? 0 })}</p>
          <p className="m-0 text-muted">{t("today.streak")}</p>
        </div>
      </Card>

      <div className="grid gap-5 sm:grid-cols-2">
        <Card className="flex flex-col gap-1">
          <CardTitle>{t("today.crystalStatus")}</CardTitle>
          <p className="m-0 text-muted">{t(`today.${crystalKey}`)}</p>
        </Card>
        <Card className="flex flex-col gap-2">
          <CardTitle>{t("today.level", { level: state?.level.level ?? 1 })}</CardTitle>
          <p className="m-0 text-muted">
            {t("today.xp", { current: state?.level.xpIntoLevel ?? 0, next: state?.level.xpForNextLevel ?? 0 })}
          </p>
          <div
            role="progressbar"
            aria-label={t("today.level", { level: state?.level.level ?? 1 })}
            aria-valuemin={0}
            aria-valuemax={state?.level.xpForNextLevel ?? 0}
            aria-valuenow={state?.level.xpIntoLevel ?? 0}
            className="h-2 overflow-hidden rounded-full bg-line"
          >
            <div
              className="h-full bg-action"
              style={{
                width: `${state && state.level.xpForNextLevel > 0 ? (state.level.xpIntoLevel / state.level.xpForNextLevel) * 100 : 0}%`,
              }}
            />
          </div>
        </Card>
      </div>

      <div className="grid gap-5 sm:grid-cols-2">
        <Card className="flex flex-col gap-2">
          <CardTitle>{t("today.dueTitle")}</CardTitle>
          <p className="m-0 text-muted">
            {data && data.due > 0 ? t("today.dueSome", { count: data.due }) : t("today.dueNone")}
          </p>
          {data && data.due > 0 && (
            <Link to="/review" className={buttonVariants({ className: "self-start" })}>
              {t("today.reviewCta", { count: data.due })}
            </Link>
          )}
        </Card>
        <Card className="flex flex-col gap-2">
          <CardTitle>{t("today.shineTitle")}</CardTitle>
          {data?.hasCards ? (
            <>
              <p className="m-0 text-2xl font-bold">{Math.round(data.shine * 100)}%</p>
              <div
                role="progressbar"
                aria-label={t("today.shineTitle")}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={Math.round(data.shine * 100)}
                className="h-2 overflow-hidden rounded-full bg-line"
              >
                <div className="h-full bg-accent" style={{ width: `${data.shine * 100}%` }} />
              </div>
              <p className="m-0 text-sm text-muted">{t("today.shineHelp")}</p>
            </>
          ) : (
            <p className="m-0 text-muted">{t("today.shineEmpty")}</p>
          )}
        </Card>
      </div>

      {data && (
        <Card className="flex items-center gap-4">
          {data.last ? (
            <>
              <div className="aspect-[2/3] w-20 shrink-0 overflow-hidden rounded-lg border border-line">
                <BookCover book={data.last} />
              </div>
              <div className="flex min-w-0 flex-1 flex-col gap-2">
                <CardTitle>{t("today.continueTitle")}</CardTitle>
                <p className="m-0 line-clamp-2 font-semibold">{data.last.title}</p>
                <p className="m-0 text-sm text-muted">{t("lib.progress", { percent: Math.round(data.progress * 100) })}</p>
                <Link to={`/read/${data.last.id}`} className={buttonVariants({ className: "self-start" })}>
                  {t("today.continueCta")}
                </Link>
              </div>
            </>
          ) : (
            <div className="flex flex-col gap-2">
              <CardTitle>{t("today.noBookTitle")}</CardTitle>
              <p className="m-0 text-muted">{t("today.noBookBody")}</p>
              <Link to="/library" className={buttonVariants({ className: "self-start" })}>
                {t("today.goLibrary")}
              </Link>
            </div>
          )}
        </Card>
      )}
    </section>
  );
}
