import type { NewsItemKind } from "@geodo/client";
import { useTranslation } from "@geodo/i18n";
import { Button, cn } from "@geodo/ui";
import { ArrowClockwise, GearSix } from "@phosphor-icons/react";
import { useEffect, useRef, useState } from "react";
import { Link } from "react-router";
import { Bolota } from "../../components/bolota";
import { CardMenu, type MenuState } from "./card-menu";
import { useNewsApi } from "./client";
import { SignedOutNews } from "./gate";
import { useImpressions } from "./hub";
import { NewsCard } from "./news-card";
import { usePullToRefresh } from "./pull-to-refresh";
import { useFeed, type FeedFilter } from "./use-feed";

export function NewsFeed({ kind }: { kind: NewsItemKind }) {
  const { t } = useTranslation();
  const api = useNewsApi();
  const [filter, setFilter] = useState<FeedFilter>("feed");
  const feed = useFeed(api, kind, filter);
  const [menu, setMenu] = useState<MenuState>(null);
  const [toast, setToast] = useState("");
  const [now, setNow] = useState(() => Date.now());
  const impressionRef = useImpressions();
  const sentinel = useRef<HTMLDivElement>(null);
  const { pull, pulling } = usePullToRefresh(() => void feed.refresh(), api !== null);

  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 60_000);
    return () => window.clearInterval(id);
  }, []);

  const { hasMore, status, loadMore } = feed;
  useEffect(() => {
    const el = sentinel.current;
    if (!el || !hasMore || status !== "idle") return;
    const io = new IntersectionObserver((e) => e[0]?.isIntersecting && void loadMore(), { rootMargin: "600px" });
    io.observe(el);
    return () => io.disconnect();
  }, [hasMore, status, loadMore, feed.entries.length]);

  if (!api) return <SignedOutNews />;

  const busy = feed.status === "loading" || feed.status === "refreshing";
  const flash = (text: string) => {
    setToast(text);
    window.setTimeout(() => setToast(""), 2500);
  };
  const close = () => setMenu(null);

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div role="group" aria-label={t("news.filter.label")} className="flex gap-1 rounded-2xl border border-line bg-sunken p-1">
          {(["feed", "saved"] as const).map((f) => (
            <button
              key={f}
              type="button"
              aria-pressed={filter === f}
              onClick={() => setFilter(f)}
              className={cn("min-h-11 rounded-xl px-4 text-sm font-semibold", filter === f ? "bg-action text-on-action shadow-sm" : "text-fg")}
            >
              {t(f === "feed" ? "news.filter.all" : "news.filter.saved")}
            </button>
          ))}
        </div>
        <div className="flex items-center gap-1">
          <Button variant="ghost" onClick={() => void feed.refresh()} disabled={busy} className="px-3">
            <ArrowClockwise size={20} aria-hidden="true" className={cn(feed.status === "refreshing" && "motion-safe:animate-spin")} />
            {feed.status === "refreshing" ? t("news.refreshing") : t("news.refresh")}
          </Button>
          <Link
            to="/news/sources"
            aria-label={t("news.sources")}
            className="grid min-h-touch min-w-touch place-items-center rounded-full text-fg hover:bg-sunken"
          >
            <GearSix size={24} aria-hidden="true" />
          </Link>
        </div>
      </div>

      <div aria-live="polite" className="sr-only" role="status">
        {busy ? t("news.loading") : toast}
      </div>
      {(pulling || pull > 0) && (
        <div aria-hidden="true" className="-mb-2 text-center text-sm text-muted" style={{ height: Math.min(pull, 64) }}>
          {pull >= 64 ? t("news.pull") : t("news.refresh")}
        </div>
      )}

      {feed.entries.length > 0 && (
        <ul aria-label={t("news.list")} className="m-0 flex list-none flex-col gap-3 p-0">
          {feed.entries.map((entry) => (
            <NewsCard key={entry.item.id} entry={entry} now={now} observeRef={impressionRef(entry.item.id)} onMenu={(e) => setMenu({ entry: e, mode: "menu" })} />
          ))}
        </ul>
      )}

      {feed.entries.length === 0 && !busy && feed.status !== "error" && (
        <div className="flex flex-col items-center gap-3 rounded-card border-2 border-dashed border-line p-8 text-center">
          <Bolota state="curled" />
          <h2 className="m-0 text-xl font-bold">{filter === "saved" ? t("news.emptySaved.title") : t("news.emptyFeed.title")}</h2>
          <p className="m-0 max-w-sm text-muted">{filter === "saved" ? t("news.emptySaved.body") : t("news.emptyFeed.body")}</p>
          {filter === "feed" && (
            <Link to="/news/sources" className="inline-flex min-h-touch items-center font-semibold text-action">
              {t("news.emptyFeed.cta")}
            </Link>
          )}
        </div>
      )}

      {feed.status === "error" && (
        <div role="alert" className="flex flex-col items-center gap-2 rounded-card border border-line bg-surface p-5 text-center">
          <p className="m-0 text-danger">{t("news.error")}</p>
          <Button variant="soft" onClick={() => void (feed.entries.length ? feed.loadMore() : feed.refresh())}>
            {t("news.retry")}
          </Button>
        </div>
      )}

      {feed.status === "loading" && feed.entries.length === 0 && (
        <ul aria-hidden="true" className="m-0 flex list-none flex-col gap-3 p-0">
          {[0, 1, 2].map((i) => (
            <li key={i} className="h-28 animate-pulse rounded-card border border-line bg-sunken motion-reduce:animate-none" />
          ))}
        </ul>
      )}

      {feed.hasMore && (
        <div ref={sentinel} className="flex justify-center">
          <Button variant="ghost" onClick={() => void feed.loadMore()} disabled={busy}>
            {busy ? t("news.loading") : t("news.loadMore")}
          </Button>
        </div>
      )}
      {!feed.hasMore && feed.entries.length > 0 && <p className="m-0 text-center text-sm text-muted">{t("news.end")}</p>}

      <CardMenu
        state={menu}
        onClose={close}
        onSave={() => {
          if (menu) {
            feed.toggleSave(menu.entry.item);
            flash(menu.entry.item.saved ? t("news.card.unsave") : t("news.card.saved"));
          }
          close();
        }}
        onLess={() => {
          if (menu) feed.dismiss(menu.entry.item, true);
          flash(t("news.card.lessDone"));
          close();
        }}
        onDismiss={() => {
          if (menu) feed.dismiss(menu.entry.item, false);
          flash(t("news.card.dismissed"));
          close();
        }}
        onWhy={() => setMenu((m) => (m ? { ...m, mode: "why" } : m))}
      />
    </div>
  );
}

