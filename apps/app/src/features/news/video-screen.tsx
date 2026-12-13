import { resolveLocale, useTranslation } from "@geodo/i18n";
import { Button } from "@geodo/ui";
import { ArrowSquareOut, BookmarkSimple, CaretLeft, Sparkle } from "@phosphor-icons/react";
import { useEffect, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router";
import { Bolota } from "../../components/bolota";
import { WatchTracker } from "./active-time";
import { setCachedSaved } from "./cache";
import { openExternal } from "./external";
import { formatDuration, timeAgo } from "./format";
import { sendSignal } from "./hub";
import { LeanIcon } from "./lean";
import { recordNewsSession } from "./record";
import { useBack, useItem } from "./use-item";
import { loadYouTubeApi, YT_PLAYING, type YTPlayer } from "./youtube";

const POLL_MS = 1000;
const FLUSH_MS = 5 * 60_000;
const MIN_WATCH_SECONDS = 3;

type PlayerStatus = "loading" | "ready" | "error";

/** Embeds the player, measures watched time and reports `watch` + a reading_session on leave. */
function useVideoPlayer(host: React.RefObject<HTMLDivElement | null>, itemId: string | undefined, videoId: string | null | undefined, knownDuration: number | null | undefined) {
  const [status, setStatus] = useState<PlayerStatus>("loading");
  const [percent, setPercent] = useState(0);

  useEffect(() => {
    const el = host.current;
    if (!el || !itemId || !videoId) return;
    let cancelled = false;
    let player: YTPlayer | null = null;
    let playing = false;
    let duration = knownDuration ?? 0;
    const tracker = new WatchTracker();
    let reported = false;

    const poll = window.setInterval(() => {
      if (!player) return;
      try {
        tracker.sample(player.getCurrentTime(), playing);
        if (!duration) duration = player.getDuration();
        if (duration > 0) setPercent(Math.round(tracker.fraction(duration) * 100));
      } catch {
        /* player not ready */
      }
    }, POLL_MS);
    const flush = () => {
      const m = tracker.takeMinutes();
      if (m >= 1) void recordNewsSession("video", itemId, m);
    };
    const periodic = window.setInterval(flush, FLUSH_MS);
    const onHide = () => {
      if (document.visibilityState === "hidden") flush();
    };
    document.addEventListener("visibilitychange", onHide);
    window.addEventListener("pagehide", flush);

    const mount = document.createElement("div");
    el.append(mount);
    loadYouTubeApi()
      .then((YT) => {
        if (cancelled) return;
        player = new YT.Player(mount, {
          host: "https://www.youtube-nocookie.com",
          videoId,
          width: "100%",
          height: "100%",
          playerVars: {
            playsinline: 1,
            fs: 1,
            rel: 0,
            modestbranding: 1,
            enablejsapi: 1,
            origin: window.location.origin,
          },
          events: {
            onReady: () => !cancelled && setStatus("ready"),
            onError: () => !cancelled && setStatus("error"),
            onStateChange: (e) => {
              playing = e.data === YT_PLAYING;
              if (!playing) tracker.pause();
            },
          },
        });
      })
      .catch(() => !cancelled && setStatus("error"));

    return () => {
      cancelled = true;
      window.clearInterval(poll);
      window.clearInterval(periodic);
      document.removeEventListener("visibilitychange", onHide);
      window.removeEventListener("pagehide", flush);
      if (!reported) {
        reported = true;
        try {
          if (player) {
            tracker.sample(player.getCurrentTime(), playing);
            if (!duration) duration = player.getDuration();
          }
        } catch {
          /* ignore */
        }
        if (tracker.seconds >= MIN_WATCH_SECONDS) sendSignal("watch", itemId, Number(tracker.fraction(duration).toFixed(3)));
        const m = tracker.takeMinutes(true);
        if (m >= 1) void recordNewsSession("video", itemId, m);
      }
      try {
        player?.destroy();
      } catch {
        /* ignore */
      }
      mount.remove();
    };
  }, [host, itemId, videoId, knownDuration]);

  return { status, percent };
}

export function VideoScreen() {
  const { id } = useParams();
  const { t, i18n } = useTranslation();
  const locale = resolveLocale(i18n.resolvedLanguage);
  const navigate = useNavigate();
  const back = useBack("/library");
  const { item, status, setSaved, signedOut } = useItem(id);
  const host = useRef<HTMLDivElement>(null);
  const player = useVideoPlayer(host, item?.id, item?.videoId, item?.durationSeconds);

  function toggleSave() {
    if (!item) return;
    const next = !item.saved;
    setSaved(next);
    sendSignal("save", item.id, next ? 1 : 0);
    void setCachedSaved(item.id, next);
  }

  function crystallize() {
    if (!item) return;
    const q = new URLSearchParams({ sourceType: "video", sourceId: item.id, sourceTitle: item.title });
    void navigate(`/crystallize?${q}`);
  }

  return (
    <div className="min-h-dvh bg-bg text-fg">
      <header className="sticky top-0 z-20 border-b border-line bg-bg/95 pt-(--inset-top) backdrop-blur">
        <div className="mx-auto flex max-w-2xl items-center gap-1 px-2" style={{ paddingLeft: "max(0.5rem, var(--inset-left))", paddingRight: "max(0.5rem, var(--inset-right))" }}>
          <button type="button" aria-label={t("news.article.back")} onClick={back} className="flex size-11 shrink-0 items-center justify-center rounded-full active:bg-sunken">
            <CaretLeft size={24} weight="bold" aria-hidden="true" />
          </button>
          <span className="min-w-0 flex-1 truncate font-semibold">{item?.sourceName ?? t("news.video.title")}</span>
          {item && (
            <button
              type="button"
              onClick={() => void openExternal(item.url)}
              className="inline-flex min-h-touch items-center gap-1.5 rounded-full px-3 text-sm font-semibold text-action active:bg-sunken"
            >
              <ArrowSquareOut size={20} aria-hidden="true" />
              {t("news.article.openOriginal")}
            </button>
          )}
        </div>
      </header>

      <main className="mx-auto flex max-w-2xl flex-col gap-4 px-5 pt-4 pb-[calc(7rem+var(--inset-bottom))]">
        <div aria-live="polite" role="status" className="sr-only">
          {status === "loading" ? t("news.loading") : ""}
        </div>
        {status === "error" && (
          <div role="alert" className="flex flex-col items-center gap-3 py-10 text-center">
            <Bolota state="curled" />
            <p className="m-0">{signedOut ? t("news.signedOut.body") : t("news.article.loadError")}</p>
            <Link to="/library" className="inline-flex min-h-touch items-center font-semibold text-action">
              {t("news.article.back")}
            </Link>
          </div>
        )}
        {item && (
          <>
            <div role="region" aria-label={t("news.video.player")} className="relative aspect-video w-full overflow-hidden rounded-card bg-black">
              <div ref={host} className="absolute inset-0 [&>iframe]:size-full" />
              {(!item.videoId || player.status === "error") && (
                <div className="absolute inset-0 grid place-items-center p-4 text-center text-sm text-white">
                  {item.videoId ? t("news.video.playerError") : t("news.video.noVideo")}
                </div>
              )}
              {player.status === "loading" && item.videoId && item.imageUrl && (
                <img src={item.imageUrl} alt="" className="pointer-events-none absolute inset-0 size-full object-cover opacity-60" />
              )}
            </div>
            <h1 className="m-0 text-xl leading-snug font-bold">{item.title}</h1>
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-muted">
              <span className="font-semibold text-fg">{item.sourceName}</span>
              <LeanIcon bias={item.sourceBias} />
              <span aria-hidden="true">·</span>
              <time dateTime={item.publishedAt}>{timeAgo(item.publishedAt, Date.now(), locale)}</time>
              {item.durationSeconds ? (
                <>
                  <span aria-hidden="true">·</span>
                  <span>{formatDuration(item.durationSeconds)}</span>
                </>
              ) : null}
            </div>
            {player.percent > 0 && <p className="m-0 text-sm text-muted">{t("news.video.watched", { percent: player.percent })}</p>}
            {item.summary && <p className="m-0 text-muted">{item.summary}</p>}
          </>
        )}
      </main>

      {item && (
        <nav aria-label={t("news.article.bar")} className="fixed inset-x-0 bottom-0 z-20 border-t border-line bg-surface/95 pb-(--inset-bottom) backdrop-blur">
          <div className="mx-auto flex max-w-2xl items-center gap-2 px-4 py-2">
            <Button variant={item.saved ? "soft" : "ghost"} aria-pressed={item.saved} onClick={toggleSave} className="flex-1">
              <BookmarkSimple size={22} weight={item.saved ? "fill" : "regular"} aria-hidden="true" />
              {item.saved ? t("news.article.saved") : t("news.article.save")}
            </Button>
            <Button onClick={crystallize} className="flex-1">
              <Sparkle size={22} weight="fill" aria-hidden="true" />
              {t("news.article.crystallize")}
            </Button>
          </div>
        </nav>
      )}
    </div>
  );
}
