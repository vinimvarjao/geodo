import { resolveLocale, useTranslation } from "@geodo/i18n";
import { Button, cn } from "@geodo/ui";
import { ArrowSquareOut, BookmarkSimple, CaretLeft, Sparkle } from "@phosphor-icons/react";
import { useEffect, useMemo, useRef } from "react";
import { Link, useNavigate, useParams } from "react-router";
import { Bolota } from "../../components/bolota";
import { ActiveTimer } from "./active-time";
import { setCachedSaved } from "./cache";
import { openExternal } from "./external";
import { readMinutes, timeAgo } from "./format";
import { sendSignal } from "./hub";
import { LeanIcon, useLeanLabel } from "./lean";
import { recordNewsSession } from "./record";
import { sanitizeArticleHtml } from "./sanitize";
import { useBack, useItem } from "./use-item";
import "./news.css";

const TICK_MS = 60_000;
const MIN_READ_SECONDS = 5;

/** Counts active reading time for an article; sends `read` and a reading_session on leave. */
function useArticleTracking(itemId: string | undefined, active: boolean): void {
  useEffect(() => {
    if (!itemId || !active) return;
    const timer = new ActiveTimer(Date.now());
    let recordedMinutes = 0;
    let finished = false;
    const mark = () => timer.activity(Date.now());
    const onVisibility = () => timer.setVisible(document.visibilityState === "visible", Date.now());
    const flush = () => {
      const m = timer.takeMinutes(Date.now());
      if (m >= 1) {
        recordedMinutes += m;
        void recordNewsSession("article", itemId, m);
      }
    };
    const events = ["pointerdown", "keydown", "wheel", "touchstart", "scroll"] as const;
    for (const ev of events) window.addEventListener(ev, mark, { passive: true, capture: true });
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("pagehide", flush);
    onVisibility();
    const interval = window.setInterval(() => {
      timer.tick(Date.now());
      flush();
    }, TICK_MS);
    return () => {
      if (finished) return;
      finished = true;
      window.clearInterval(interval);
      for (const ev of events) window.removeEventListener(ev, mark, { capture: true });
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("pagehide", flush);
      const now = Date.now();
      const left = timer.seconds(now);
      const total = left + recordedMinutes * 60;
      const rest = timer.takeRoundedMinutes(now);
      if (rest >= 1) void recordNewsSession("article", itemId, rest);
      if (total >= MIN_READ_SECONDS) sendSignal("read", itemId, total);
    };
  }, [itemId, active]);
}

export function ArticleScreen() {
  const { id } = useParams();
  const { t, i18n } = useTranslation();
  const locale = resolveLocale(i18n.resolvedLanguage);
  const navigate = useNavigate();
  const back = useBack("/library");
  const { item, status, fromCache, setSaved, signedOut } = useItem(id);
  const leanLabel = useLeanLabel();
  const bodyRef = useRef<HTMLDivElement>(null);
  const html = useMemo(() => (item?.contentHtml ? sanitizeArticleHtml(item.contentHtml) : ""), [item?.contentHtml]);
  const hasText = html.length > 0;

  // Time on the summary or the paywall notice counts too: the reader is still reading.
  useArticleTracking(item?.id, Boolean(item));

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [id]);

  useEffect(() => {
    const el = bodyRef.current;
    if (!el) return;
    const onClick = (e: MouseEvent) => {
      const a = (e.target as Element | null)?.closest("a");
      if (!a) return;
      e.preventDefault();
      void openExternal(a.href);
    };
    el.addEventListener("click", onClick);
    return () => el.removeEventListener("click", onClick);
  }, [html]);

  function toggleSave() {
    if (!item) return;
    const next = !item.saved;
    setSaved(next);
    sendSignal("save", item.id, next ? 1 : 0);
    void setCachedSaved(item.id, next);
  }

  function crystallize() {
    if (!item) return;
    const q = new URLSearchParams({ sourceType: "article", sourceId: item.id, sourceTitle: item.title });
    void navigate(`/crystallize?${q}`);
  }

  const minutes = readMinutes(item?.wordCount ?? null);

  return (
    <div className="min-h-dvh bg-bg text-fg">
      <header className="sticky top-0 z-20 border-b border-line bg-bg/95 pt-(--inset-top) backdrop-blur">
        <div className="mx-auto flex max-w-[38rem] items-center gap-1 px-2 pl-[max(0.5rem,var(--inset-left))] pr-[max(0.5rem,var(--inset-right))]">
          <button type="button" aria-label={t("news.article.back")} onClick={back} className="flex size-11 shrink-0 items-center justify-center rounded-full active:bg-sunken">
            <CaretLeft size={24} weight="bold" aria-hidden="true" />
          </button>
          <span className="min-w-0 flex-1 truncate font-semibold">{item?.sourceName ?? ""}</span>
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

      <main
        className="mx-auto max-w-[38rem] px-5 pt-6 pb-[calc(7rem+var(--inset-bottom))]"
        style={{ paddingLeft: "max(1.25rem, var(--inset-left))", paddingRight: "max(1.25rem, var(--inset-right))" }}
      >
        <div aria-live="polite" className="sr-only" role="status">
          {status === "loading" ? t("news.loading") : ""}
        </div>
        {status === "loading" && (
          <div aria-hidden="true" className="flex flex-col gap-3">
            <div className="h-8 w-4/5 animate-pulse rounded-lg bg-sunken motion-reduce:animate-none" />
            <div className="h-4 w-2/5 animate-pulse rounded-lg bg-sunken motion-reduce:animate-none" />
            <div className="h-40 animate-pulse rounded-xl bg-sunken motion-reduce:animate-none" />
          </div>
        )}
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
          <article className="flex flex-col gap-4">
            {fromCache && (
              <p role="status" className="m-0 rounded-2xl bg-sunken px-3 py-2 text-sm text-muted">
                {t("news.article.offlineCopy")}
              </p>
            )}
            <header className="flex flex-col gap-3">
              <h1 className="m-0 font-reading text-[1.75rem] leading-tight font-semibold">{item.title}</h1>
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-muted">
                <span className="font-semibold text-fg">{item.sourceName}</span>
                <LeanIcon bias={item.sourceBias} />
                <span className="sr-only">{leanLabel(item.sourceBias)}</span>
                <span aria-hidden="true">·</span>
                <time dateTime={item.publishedAt}>{timeAgo(item.publishedAt, Date.now(), locale)}</time>
                {item.author && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>{item.author}</span>
                  </>
                )}
                {minutes && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>{t("news.article.readTime", { count: minutes })}</span>
                  </>
                )}
              </div>
            </header>
            {item.imageUrl && !hasText && <img src={item.imageUrl} alt="" className="w-full rounded-xl" />}
            {hasText ? (
              <div ref={bodyRef} className="news-prose" dangerouslySetInnerHTML={{ __html: html }} />
            ) : (
              <div role="note" className="flex flex-col items-start gap-3 rounded-card border border-line bg-surface p-4">
                <p className="m-0 font-bold">{t("news.article.paywallTitle")}</p>
                <p className="m-0 text-muted">{item.paywall ? t("news.article.paywallBody") : t("news.article.noContentBody")}</p>
                {item.summary && <p className="m-0 font-reading italic">{item.summary}</p>}
                <Button variant="soft" onClick={() => void openExternal(item.url)}>
                  <ArrowSquareOut size={20} aria-hidden="true" />
                  {t("news.article.openOriginal")}
                </Button>
              </div>
            )}
          </article>
        )}
      </main>

      {item && (
        <nav
          aria-label={t("news.article.bar")}
          className="fixed inset-x-0 bottom-0 z-20 border-t border-line bg-surface/95 pb-(--inset-bottom) backdrop-blur"
        >
          <div className="mx-auto flex max-w-[38rem] items-center gap-2 px-4 py-2">
            <Button variant={item.saved ? "soft" : "ghost"} aria-pressed={item.saved} onClick={toggleSave} className="flex-1">
              <BookmarkSimple size={22} weight={item.saved ? "fill" : "regular"} aria-hidden="true" />
              {item.saved ? t("news.article.saved") : t("news.article.save")}
            </Button>
            <Button onClick={crystallize} className={cn("flex-1")}>
              <Sparkle size={22} weight="fill" aria-hidden="true" />
              {t("news.article.crystallize")}
            </Button>
          </div>
        </nav>
      )}
    </div>
  );
}

