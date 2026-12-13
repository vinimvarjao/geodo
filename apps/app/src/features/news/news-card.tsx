import type { FeedEntry, FeedSlot } from "@geodo/client";
import { resolveLocale, useTranslation } from "@geodo/i18n";
import { cn } from "@geodo/ui";
import { BookmarkSimple, DotsThree, Play } from "@phosphor-icons/react";
import { useRef } from "react";
import { Link } from "react-router";
import { formatDuration, timeAgo } from "./format";
import { sendSignal } from "./hub";
import { LeanIcon } from "./lean";

export function SlotChip({ slot }: { slot: FeedSlot }) {
  const { t } = useTranslation();
  if (slot === "affinity") return null;
  return (
    <span className="inline-flex items-center rounded-full bg-accent/25 px-2 py-0.5 text-xs font-semibold text-accent-text">
      {t(`news.slot.${slot}`)}
    </span>
  );
}

const LONG_PRESS_MS = 500;

export function NewsCard({
  entry,
  now,
  observeRef,
  onMenu,
}: {
  entry: FeedEntry;
  now: number;
  observeRef: (el: HTMLElement | null) => void;
  onMenu: (entry: FeedEntry) => void;
}) {
  const { t, i18n } = useTranslation();
  const locale = resolveLocale(i18n.resolvedLanguage);
  const { item, slot } = entry;
  const isVideo = item.kind === "video";
  const press = useRef<{ timer: number; fired: boolean } | null>(null);
  const to = isVideo ? `/videos/${item.id}` : `/news/${item.id}`;

  function startPress() {
    cancelPress();
    const state = { fired: false, timer: window.setTimeout(() => {
      state.fired = true;
      onMenu(entry);
    }, LONG_PRESS_MS) };
    press.current = state;
  }
  function cancelPress() {
    if (press.current) window.clearTimeout(press.current.timer);
  }

  const meta = (
    <div className="flex min-w-0 items-center gap-2 text-sm text-muted">
      <span className="min-w-0 truncate font-semibold text-fg">{item.sourceName}</span>
      <LeanIcon bias={item.sourceBias} />
      <span aria-hidden="true">·</span>
      <time dateTime={item.publishedAt} className="shrink-0">
        {timeAgo(item.publishedAt, now, locale)}
      </time>
    </div>
  );

  return (
    <li ref={observeRef} className="relative">
      <article
        className="flex flex-col gap-2 rounded-card border border-line bg-surface p-3 shadow-sm"
        onPointerDown={startPress}
        onPointerUp={cancelPress}
        onPointerLeave={cancelPress}
        onPointerCancel={cancelPress}
        onPointerMove={(e) => {
          if (Math.abs(e.movementX) + Math.abs(e.movementY) > 6) cancelPress();
        }}
        onContextMenu={(e) => {
          e.preventDefault();
          onMenu(entry);
        }}
      >
        {isVideo && item.imageUrl && (
          <Link to={to} tabIndex={-1} aria-hidden="true" onClick={() => sendSignal("open", item.id)} className="relative block aspect-video overflow-hidden rounded-xl bg-sunken">
            <img src={item.imageUrl} alt="" loading="lazy" className="size-full object-cover" draggable={false} />
            <span className="absolute inset-0 grid place-items-center">
              <span className="grid size-12 place-items-center rounded-full bg-black/55 text-white">
                <Play size={24} weight="fill" aria-hidden="true" />
              </span>
            </span>
            {item.durationSeconds ? (
              <span className="absolute bottom-2 right-2 rounded-md bg-black/70 px-1.5 py-0.5 text-xs font-semibold text-white">
                {formatDuration(item.durationSeconds)}
              </span>
            ) : null}
          </Link>
        )}
        <div className="flex items-start gap-3">
          <div className="flex min-w-0 flex-1 flex-col gap-1.5">
            {meta}
            <h3 className="m-0 text-base leading-snug font-bold">
              <Link
                to={to}
                onClick={(e) => {
                  if (press.current?.fired) {
                    e.preventDefault();
                    press.current.fired = false;
                    return;
                  }
                  sendSignal("open", item.id);
                }}
                className="text-fg no-underline after:absolute after:inset-0 after:rounded-card after:content-['']"
              >
                {item.title}
              </Link>
            </h3>
            {!isVideo && item.summary && <p className="m-0 line-clamp-2 text-sm text-muted">{item.summary}</p>}
            <div className="flex min-h-7 flex-wrap items-center gap-1.5 pr-11">
              {item.topic && (
                <span className="inline-flex items-center rounded-full bg-action-soft px-2 py-0.5 text-xs font-semibold text-on-action-soft">
                  {t(`news.topics.${item.topic}`)}
                </span>
              )}
              <SlotChip slot={slot} />
              {isVideo && item.durationSeconds && !item.imageUrl ? (
                <span className="text-xs text-muted">{formatDuration(item.durationSeconds)}</span>
              ) : null}
              {item.saved && (
                <span className="inline-flex items-center gap-1 text-xs font-semibold text-muted">
                  <BookmarkSimple size={14} weight="fill" aria-hidden="true" />
                  {t("news.card.saved")}
                </span>
              )}
            </div>
          </div>
          {!isVideo && item.imageUrl && (
            <img src={item.imageUrl} alt="" loading="lazy" draggable={false} className="size-20 shrink-0 rounded-xl bg-sunken object-cover" />
          )}
        </div>
        <button
          type="button"
          aria-label={t("news.card.more", { title: item.title })}
          onClick={() => onMenu(entry)}
          className={cn(
            "absolute right-1 z-[1] grid min-h-touch min-w-touch place-items-center rounded-full text-muted hover:bg-sunken active:bg-sunken",
            "bottom-0.5",
          )}
        >
          <DotsThree size={26} weight="bold" aria-hidden="true" />
        </button>
      </article>
    </li>
  );
}
