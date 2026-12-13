import type { FeedEntry, NewsItem, NewsItemKind } from "@geodo/client";
import { useCallback, useEffect, useRef, useState } from "react";
import { setCachedSaved } from "./cache";
import type { NewsApi } from "./fake-client";
import { sendSignal } from "./hub";

export type FeedFilter = "feed" | "saved";
export type FeedStatus = "idle" | "loading" | "refreshing" | "error";

export interface FeedState {
  entries: FeedEntry[];
  status: FeedStatus;
  hasMore: boolean;
  refresh: () => Promise<void>;
  loadMore: () => Promise<void>;
  toggleSave: (item: NewsItem) => void;
  dismiss: (item: NewsItem, lessLikeThis: boolean) => void;
}

export const PAGE_SIZE = 20;

/** Cursor-paginated feed for one kind; the "saved" filter lists saved items without ranking. */
export function useFeed(api: NewsApi | null, kind: NewsItemKind, filter: FeedFilter): FeedState {
  const [entries, setEntries] = useState<FeedEntry[]>([]);
  const [status, setStatus] = useState<FeedStatus>("loading");
  const [cursor, setCursor] = useState<string | null>(null);
  const [loaded, setLoaded] = useState(false);
  const generation = useRef(0);
  const busy = useRef(false);

  const fetchPage = useCallback(
    async (reset: boolean, from: string | null) => {
      if (!api || busy.current) return;
      busy.current = true;
      const gen = ++generation.current;
      setStatus(reset ? (loaded ? "refreshing" : "loading") : "loading");
      try {
        if (filter === "saved") {
          const res = await api.saved();
          if (gen !== generation.current) return;
          if (!res.ok) return setStatus("error");
          setEntries(res.value.items.filter((i) => i.kind === kind).map((item) => ({ item, slot: "affinity", pairedWith: null })));
          setCursor(null);
        } else {
          const res = await api.feed({ kind, limit: PAGE_SIZE, ...(from ? { cursor: from } : {}) });
          if (gen !== generation.current) return;
          if (!res.ok) return setStatus("error");
          setEntries((prev) => {
            if (reset) return res.value.entries;
            const seen = new Set(prev.map((e) => e.item.id));
            return [...prev, ...res.value.entries.filter((e) => !seen.has(e.item.id))];
          });
          setCursor(res.value.cursor);
        }
        setLoaded(true);
        setStatus("idle");
      } catch {
        if (gen === generation.current) setStatus("error");
      } finally {
        busy.current = false;
      }
    },
    [api, kind, filter, loaded],
  );

  useEffect(() => {
    generation.current++;
    busy.current = false;
    setEntries([]);
    setCursor(null);
    setLoaded(false);
    if (api) void fetchPageRef.current(true, null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [api, kind, filter]);

  const fetchPageRef = useRef(fetchPage);
  fetchPageRef.current = fetchPage;

  const refresh = useCallback(() => fetchPage(true, null), [fetchPage]);
  const loadMore = useCallback(async () => {
    if (cursor) await fetchPage(false, cursor);
  }, [cursor, fetchPage]);

  const toggleSave = useCallback(
    (item: NewsItem) => {
      const next = !item.saved;
      setEntries((prev) => {
        const mapped = prev.map((e) => (e.item.id === item.id ? { ...e, item: { ...e.item, saved: next } } : e));
        return filter === "saved" && !next ? mapped.filter((e) => e.item.id !== item.id) : mapped;
      });
      sendSignal("save", item.id, next ? 1 : 0);
      void setCachedSaved(item.id, next);
    },
    [filter],
  );

  const dismiss = useCallback((item: NewsItem, lessLikeThis: boolean) => {
    setEntries((prev) => prev.filter((e) => e.item.id !== item.id));
    sendSignal(lessLikeThis ? "less_like_this" : "dismiss", item.id);
  }, []);

  return { entries, status, hasMore: cursor !== null, refresh, loadMore, toggleSave, dismiss };
}
