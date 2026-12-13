import { computeState } from "@geodo/core";
import { useTranslation } from "@geodo/i18n";
import { Button, buttonVariants, Card, cn } from "@geodo/ui";
import { useCallback, useEffect, useMemo, useRef, useState, type PointerEvent } from "react";
import { Link } from "react-router";
import { Bolota } from "../../components/bolota";
import { currentShine, dueCards, previewIntervals, rateCard, type Rating } from "../../data/cards";
import { loadGeodoEvents } from "../../data/events";
import type { CardRow } from "../../data/types";
import { intervalLabel } from "./interval-label";

const SWIPE_PX = 80;
/** A card that comes back within this window is shown again in the same session. */
const REQUEUE_MS = 20 * 60_000;

const timezone = () => Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
const totalXp = async (now: number) => computeState(await loadGeodoEvents(), now, { timezone: timezone() }).totalXp;

const buttons = [
  { rating: 1, key: "review.again", tone: "bg-danger text-on-danger" },
  { rating: 2, key: "review.hard", tone: "bg-action-soft text-on-action-soft" },
  { rating: 3, key: "review.good", tone: "bg-action text-on-action" },
  { rating: 4, key: "review.easy", tone: "bg-accent text-on-accent" },
] as const;

interface Summary {
  xp: number;
  shine: number;
}

export function ReviewScreen() {
  const { t } = useTranslation();
  const [queue, setQueue] = useState<CardRow[] | null>(null);
  const [revealed, setRevealed] = useState(false);
  const [reviewed, setReviewed] = useState(0);
  const [summary, setSummary] = useState<Summary | null>(null);
  const startXp = useRef(0);
  const busy = useRef(false);
  const drag = useRef<{ x: number; y: number } | null>(null);
  const [offset, setOffset] = useState(0);
  const showRef = useRef<HTMLButtonElement>(null);
  const goodRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const now = Date.now();
      const [cards, xp] = await Promise.all([dueCards(now), totalXp(now)]);
      if (cancelled) return;
      startXp.current = xp;
      setQueue(cards);
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const current = queue?.[0];
  const intervals = useMemo(() => (current ? previewIntervals(current, Date.now()) : null), [current]);

  useEffect(() => {
    if (!current) return;
    (revealed ? goodRef : showRef).current?.focus();
  }, [current, revealed]);

  const rate = useCallback(
    async (rating: Rating) => {
      if (!current || busy.current) return;
      busy.current = true;
      try {
        const now = Date.now();
        const updated = await rateCard(current.id, rating, now);
        const rest = (queue ?? []).slice(1);
        if (updated && updated.due - now <= REQUEUE_MS) rest.push(updated);
        setReviewed((n) => n + 1);
        setRevealed(false);
        setQueue(rest);
        if (rest.length === 0) {
          const end = Date.now();
          const [xp, shine] = await Promise.all([totalXp(end), currentShine(end)]);
          setSummary({ xp: Math.max(0, xp - startXp.current), shine });
        }
      } finally {
        busy.current = false;
      }
    },
    [current, queue],
  );

  useEffect(() => {
    if (!current) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      const onControl = target?.closest("button, a, input, textarea, select") != null;
      if (!revealed) {
        if (e.key === " " && !onControl) {
          e.preventDefault();
          setRevealed(true);
        }
        return;
      }
      if (e.key >= "1" && e.key <= "4") {
        e.preventDefault();
        void rate(Number(e.key) as Rating);
      } else if (e.key === " " && !onControl) {
        e.preventDefault();
        void rate(3);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [current, revealed, rate]);

  const onPointerDown = (e: PointerEvent) => {
    drag.current = { x: e.clientX, y: e.clientY };
  };
  const onPointerMove = (e: PointerEvent) => {
    if (!drag.current || !revealed) return;
    const dx = e.clientX - drag.current.x;
    if (Math.abs(dx) > 10 && Math.abs(dx) > Math.abs(e.clientY - drag.current.y)) setOffset(dx);
  };
  const onPointerUp = (e: PointerEvent) => {
    const start = drag.current;
    drag.current = null;
    setOffset(0);
    if (!start) return;
    const dx = e.clientX - start.x;
    const dy = e.clientY - start.y;
    if (!revealed) {
      if (dy < -SWIPE_PX) setRevealed(true);
      return;
    }
    if (Math.abs(dx) >= SWIPE_PX && Math.abs(dx) > Math.abs(dy)) void rate(dx < 0 ? 1 : 3);
  };

  if (queue === null) return <section aria-busy="true" className="min-h-40" />;

  if (summary || (queue.length === 0 && reviewed > 0)) {
    return (
      <section className="flex flex-col gap-5">
        <h1 className="text-3xl font-bold">{t("review.doneTitle")}</h1>
        <Card className="flex flex-col items-center gap-3 text-center" role="status">
          <Bolota state="shining" shine={summary?.shine ?? 1} />
          <p className="m-0 text-lg font-semibold">{t("review.doneCount", { count: reviewed })}</p>
          <p className="m-0 text-2xl font-bold text-action">{t("review.doneXp", { xp: summary?.xp ?? 0 })}</p>
          <p className="m-0 text-muted">{t("review.doneShine", { percent: Math.round((summary?.shine ?? 0) * 100) })}</p>
          <Link to="/" className={buttonVariants({ className: "mt-2" })}>
            {t("review.backToday")}
          </Link>
        </Card>
      </section>
    );
  }

  if (!current) {
    return (
      <section className="flex flex-col gap-5">
        <h1 className="text-3xl font-bold">{t("review.title")}</h1>
        <Card className="flex flex-col items-center gap-3 text-center">
          <Bolota state="open" />
          <p className="m-0 text-lg font-semibold">{t("review.emptyTitle")}</p>
          <p className="m-0 text-muted">{t("review.emptyBody")}</p>
          <Link to="/" className={buttonVariants({ className: "mt-2" })}>
            {t("review.backToday")}
          </Link>
        </Card>
      </section>
    );
  }

  const total = reviewed + queue.length;
  return (
    <section className="flex flex-col gap-4">
      <div className="flex items-center justify-between gap-3">
        <h1 className="m-0 text-2xl font-bold">{t("review.title")}</h1>
        <Link to="/" className={buttonVariants({ variant: "ghost" })}>
          {t("review.exit")}
        </Link>
      </div>
      <p className="m-0 text-sm text-muted">{t("review.progress", { current: reviewed + 1, total })}</p>
      <div
        role="progressbar"
        aria-label={t("review.title")}
        aria-valuemin={0}
        aria-valuemax={total}
        aria-valuenow={reviewed}
        className="h-2 overflow-hidden rounded-full bg-line"
      >
        <div className="h-full bg-action" style={{ width: `${(reviewed / total) * 100}%` }} />
      </div>

      <Card
        className="flex min-h-64 touch-pan-y flex-col justify-center gap-4 select-none motion-safe:transition-transform"
        style={{ transform: offset ? `translateX(${offset}px) rotate(${offset / 40}deg)` : undefined }}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={() => {
          drag.current = null;
          setOffset(0);
        }}
      >
        <div>
          <p className="m-0 text-sm font-semibold text-muted">{t("review.front")}</p>
          <p className="m-0 mt-1 text-xl font-semibold whitespace-pre-wrap">{current.front}</p>
        </div>
        <div aria-live="polite" className={cn(revealed && "border-t border-line pt-4")}>
          {revealed && (
            <>
              <p className="m-0 text-sm font-semibold text-muted">{t("review.back")}</p>
              <p className="m-0 mt-1 text-xl whitespace-pre-wrap">{current.back}</p>
            </>
          )}
        </div>
      </Card>

      {revealed && intervals ? (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {buttons.map((b, i) => {
            const label = t(b.key);
            const interval = intervalLabel(t, intervals[b.rating]);
            return (
              <button
                key={b.rating}
                ref={b.rating === 3 ? goodRef : undefined}
                type="button"
                aria-label={t("review.rateAria", { label, interval })}
                aria-keyshortcuts={String(i + 1)}
                onClick={() => void rate(b.rating)}
                className={cn(
                  "flex min-h-14 min-w-touch flex-col items-center justify-center rounded-2xl px-2 py-2 font-semibold transition-colors hover:brightness-95",
                  b.tone,
                )}
              >
                <span aria-hidden="true">{label}</span>
                <span aria-hidden="true" className="text-sm font-normal opacity-90">
                  {interval}
                </span>
              </button>
            );
          })}
        </div>
      ) : (
        <Button ref={showRef} size="lg" aria-keyshortcuts="Space" onClick={() => setRevealed(true)}>
          {t("review.show")}
        </Button>
      )}
      <p className="m-0 text-center text-sm text-muted">{t("review.hint")}</p>
    </section>
  );
}
