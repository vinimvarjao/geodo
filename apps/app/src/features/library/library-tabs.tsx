import { useTranslation } from "@geodo/i18n";
import { cn } from "@geodo/ui";
import { useRef, useState, type KeyboardEvent } from "react";

export type LibraryTab = "books" | "news" | "videos";
const TABS: readonly LibraryTab[] = ["books", "news", "videos"];
const STORAGE_KEY = "geodo.libraryTab";

export function useLibraryTab(): [LibraryTab, (tab: LibraryTab) => void] {
  const [tab, setTab] = useState<LibraryTab>(() => {
    const stored = localStorage.getItem(STORAGE_KEY);
    return TABS.includes(stored as LibraryTab) ? (stored as LibraryTab) : "books";
  });
  return [
    tab,
    (next) => {
      localStorage.setItem(STORAGE_KEY, next);
      setTab(next);
    },
  ];
}

/** Sticky top tabs: Books | News | Videos. */
export function LibraryTabs({ value, onChange }: { value: LibraryTab; onChange: (tab: LibraryTab) => void }) {
  const { t } = useTranslation();
  const refs = useRef<Record<string, HTMLButtonElement | null>>({});

  function onKeyDown(e: KeyboardEvent, index: number) {
    const delta = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
    if (!delta) return;
    e.preventDefault();
    const next = TABS[(index + delta + TABS.length) % TABS.length]!;
    onChange(next);
    refs.current[next]?.focus();
  }

  return (
    <div className="sticky top-(--inset-top) z-20 -mx-5 bg-bg px-5 pt-1 md:-mx-8 md:px-8">
      <div role="tablist" aria-label={t("news.tabs.label")} className="flex border-b border-line">
        {TABS.map((tab, i) => {
          const selected = tab === value;
          return (
            <button
              key={tab}
              ref={(el) => {
                refs.current[tab] = el;
              }}
              type="button"
              role="tab"
              id={`library-tab-${tab}`}
              aria-selected={selected}
              aria-controls={`library-panel-${tab}`}
              tabIndex={selected ? 0 : -1}
              onClick={() => onChange(tab)}
              onKeyDown={(e) => onKeyDown(e, i)}
              className={cn(
                "relative min-h-12 flex-1 px-2 text-base font-semibold transition-colors",
                selected ? "text-action" : "text-muted",
              )}
            >
              {t(`news.tabs.${tab}`)}
              <span
                aria-hidden="true"
                className={cn("absolute inset-x-3 bottom-[-1px] h-[3px] rounded-full", selected ? "bg-action" : "bg-transparent")}
              />
            </button>
          );
        })}
      </div>
    </div>
  );
}
