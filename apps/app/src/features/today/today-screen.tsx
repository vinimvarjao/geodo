import { localDay, type GeodoEvent, type Mood, type TodayStatus } from "@geodo/core";
import { useTranslation } from "@geodo/i18n";
import { buttonVariants, Card, CardTitle, ProgressRing } from "@geodo/ui";
import { CheckCircleIcon, CircleIcon, DiamondIcon, ShieldIcon } from "@phosphor-icons/react";
import { useEffect, useState } from "react";
import { Link } from "react-router";
import { Bolota, type BolotaScene, type BolotaState } from "../../components/bolota";
import { bookProgressMap } from "../../data/books";
import { countDueCards, currentShine, listCards } from "../../data/cards";
import { db } from "../../data/db";
import { loadGeodoState, useGeodoState } from "../../data/geodo-state";
import { useLive } from "../../data/live";
import { dayNumber } from "../habits/dates";
import { BookCover } from "../library/book-cover";
import { QuestsCard } from "../quests/quests-card";

const DAILY_GOAL_MINUTES = 10;
const FULL_WORDS = 40;
const FULL_AUDIO_SECONDS = 30;
const moodToBolota: Record<Mood, BolotaState> = {
  shining: "shining",
  open: "open",
  worried: "worried",
  curled: "curled",
  sleeping: "sleeping",
};
/** How Bolota greets the user, once each time the app is opened. */
const GREETING: Partial<Record<Mood, BolotaScene>> = { open: "wake", shining: "cheer", sleeping: "sleep" };
let greeted = false;

interface TodayProgress {
  minutes: number;
  crystallized: boolean;
  pausedUntil: string | null;
}

export function summarizeToday(events: readonly GeodoEvent[], timezone: string, now: number): TodayProgress {
  const today = localDay(now, timezone);
  let minutes = 0;
  let crystallized = false;
  let pausedUntil: string | null = null;
  for (const e of events) {
    if (e.type === "reading_session" && e.at <= now && localDay(e.at, timezone) === today) minutes += e.minutes;
    if (
      e.type === "crystallization" &&
      e.at <= now &&
      localDay(e.at, timezone) === today &&
      ((e.wordCount ?? 0) >= FULL_WORDS || (e.audioSeconds ?? 0) >= FULL_AUDIO_SECONDS)
    ) {
      crystallized = true;
    }
    if (e.type === "pause" && dayNumber(e.from) <= dayNumber(today) && dayNumber(e.to) >= dayNumber(today)) {
      if (pausedUntil === null || dayNumber(e.to) > dayNumber(pausedUntil)) pausedUntil = e.to;
    }
  }
  return { minutes, crystallized, pausedUntil };
}

type HeadlineKey = "paused" | "rest" | "full" | "minimum" | "curled" | "worried" | "open";

export function headlineKey(status: TodayStatus, mood: Mood): HeadlineKey {
  if (status === "paused" || status === "rest" || status === "full" || status === "minimum") return status;
  if (mood === "curled" || mood === "worried") return mood;
  return "open";
}

function formatDay(day: string, lang: string): string {
  return new Date(`${day}T12:00:00Z`).toLocaleDateString(lang, { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });
}

async function loadToday() {
  const now = Date.now();
  const snapshot = await loadGeodoState(now);
  const timezone = snapshot.settings.timezone ?? "UTC";
  const progress = summarizeToday(snapshot.events, timezone, now);
  const books = (await db.books.toArray()).filter((b) => !b.deletedAt && b.lastOpenedAt);
  const last = books.sort((a, b) => (b.lastOpenedAt ?? 0) - (a.lastOpenedAt ?? 0))[0];
  const progressOfBook = last ? ((await bookProgressMap()).get(last.id) ?? 0) : 0;
  const due = await countDueCards(now);
  const hasCards = (await listCards()).length > 0;
  const shine = await currentShine(now);
  return { progress, last, progressOfBook, due, hasCards, shine };
}

function CheckItem({ done, label }: { done: boolean; label: string }) {
  const Icon = done ? CheckCircleIcon : CircleIcon;
  return (
    <li className="flex items-center gap-3">
      <Icon size={26} weight={done ? "fill" : "regular"} className={done ? "text-accent" : "text-muted"} aria-hidden />
      <span className={done ? "font-semibold" : undefined}>{label}</span>
    </li>
  );
}

export function TodayScreen() {
  const { t, i18n } = useTranslation();
  const lang = i18n.resolvedLanguage ?? "pt-BR";
  const snapshot = useGeodoState();
  const state = snapshot?.state;
  const data = useLive(loadToday);
  const [greeting, setGreeting] = useState<BolotaScene>();
  const mood = state?.mood;
  useEffect(() => {
    if (!mood || greeted) return;
    greeted = true;
    setGreeting(GREETING[mood]);
  }, [mood]);
  const maxFreezes = snapshot?.settings.maxFreezes ?? 2;
  const progress = snapshot ? summarizeToday(snapshot.events, snapshot.settings.timezone ?? "UTC", snapshot.now) : undefined;
  const minutes = progress?.minutes ?? 0;
  const percent = Math.min(100, Math.round((minutes / DAILY_GOAL_MINUTES) * 100));
  const status = state?.todayStatus ?? "none";
  const dayOver = status === "full" || status === "minimum";
  const date = progress?.pausedUntil ? formatDay(progress.pausedUntil, lang) : "";
  const headlines = {
    paused: t("today.headline.paused", { date }),
    rest: t("today.headline.rest"),
    full: t("today.headline.full"),
    minimum: t("today.headline.minimum"),
    curled: t("today.headline.curled"),
    worried: t("today.headline.worried"),
    open: t("today.headline.open"),
  } satisfies Record<HeadlineKey, string>;
  const headline = headlines[headlineKey(status, state?.mood ?? "open")];
  const repair = state?.repair ?? null;
  const repairRemaining = repair ? Math.max(0, repair.needed - repair.extraCrystallizations) : 0;
  const freezes = state?.freezes ?? 0;

  return (
    <section className="flex flex-col gap-5">
      <h1 className="text-3xl font-bold">{t("today.title")}</h1>
      <Card className="flex flex-col items-center gap-3 text-center">
        {mood ? (
          <Bolota state={moodToBolota[mood]} shine={data?.hasCards ? data.shine : undefined} scene={greeting} playful />
        ) : (
          <div className="size-40" />
        )}
        <p className="m-0 text-lg font-semibold" aria-live="polite">
          {state ? headline : t("today.subtitle")}
        </p>
      </Card>

      <Card className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <DiamondIcon size={44} weight="fill" className={state && state.streak > 0 ? "text-accent" : "text-muted"} aria-hidden />
          <div className="flex flex-col">
            <CardTitle>{t("today.streak")}</CardTitle>
            <p className="m-0 text-2xl font-bold">{t("today.streakDays", { count: state?.streak ?? 0 })}</p>
            <p className="m-0 text-sm text-muted">{t("today.record", { count: state?.longestStreak ?? 0 })}</p>
          </div>
        </div>
        <div className="flex flex-col items-end gap-1">
          <span className="text-sm font-semibold">{t("today.freezes")}</span>
          <span
            tabIndex={0}
            role="img"
            className="flex gap-1 rounded-md"
            title={t("today.freezesTooltip", { max: maxFreezes })}
            aria-label={`${t("today.freezesCount", { count: freezes, max: maxFreezes })}. ${t("today.freezesTooltip", { max: maxFreezes })}`}
          >
            {Array.from({ length: maxFreezes }, (_, i) => (
              <ShieldIcon key={i} size={28} weight={i < freezes ? "fill" : "regular"} className={i < freezes ? "text-accent" : "text-muted"} />
            ))}
          </span>
          <span className="text-xs text-muted">{t("today.freezesCount", { count: freezes, max: maxFreezes })}</span>
        </div>
      </Card>

      {repair && (
        <Card className="flex flex-col gap-2 border-2 border-accent" role="region" aria-label={t("today.repairTitle")}>
          <CardTitle>{t("today.repairTitle")}</CardTitle>
          <p className="m-0">
            {t("today.repairBody", {
              count: repairRemaining,
              date: formatDay(repair.deadlineDay, lang),
              streak: repair.streakBeforeMiss,
            })}
          </p>
          <p className="m-0 text-sm text-muted">
            {t("today.repairProgress", { done: Math.min(repair.extraCrystallizations, repair.needed), needed: repair.needed })}
          </p>
          <Link to="/crystallize" className={buttonVariants({ className: "self-start" })}>
            {t("today.repairCta")}
          </Link>
        </Card>
      )}

      <Card className="flex items-center gap-5">
        <ProgressRing value={percent} tone="accent" size={112} label={t("today.ringLabel")}>
          <span className="text-center text-sm font-bold leading-tight">
            {t("today.ringValue", { minutes, goal: DAILY_GOAL_MINUTES })}
          </span>
        </ProgressRing>
        <div className="flex min-w-0 flex-1 flex-col gap-2">
          <CardTitle>{t("today.checklistTitle")}</CardTitle>
          {status === "rest" || status === "paused" ? (
            <p className="m-0 text-muted">{t(status === "rest" ? "today.crystalRest" : "today.crystalPaused")}</p>
          ) : (
            <>
              <ul className="m-0 flex list-none flex-col gap-2 p-0">
                <CheckItem done={minutes >= DAILY_GOAL_MINUTES} label={t("today.checkRead", { minutes: DAILY_GOAL_MINUTES })} />
                <CheckItem done={progress?.crystallized ?? false} label={t("today.checkCrystallize", { words: FULL_WORDS })} />
              </ul>
              {!dayOver && <p className="m-0 text-sm text-muted">{t("today.minimumHint")}</p>}
              {status === "minimum" && <p className="m-0 text-sm text-muted">{t("today.minimumDone")}</p>}
            </>
          )}
        </div>
      </Card>

      <QuestsCard />

      <div className="grid gap-5">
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
                <p className="m-0 text-sm text-muted">{t("lib.progress", { percent: Math.round(data.progressOfBook * 100) })}</p>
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
