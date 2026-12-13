import type { NewsItemFull } from "@geodo/client";
import { useEffect, useState } from "react";
import { useNavigate } from "react-router";
import { cacheItem, getCached } from "./cache";
import { useNewsApi } from "./client";

export type ItemStatus = "loading" | "ready" | "error";

/** Loads one item: cached copy first (instant, works offline), then the server. */
export function useItem(id: string | undefined): {
  item: NewsItemFull | null;
  status: ItemStatus;
  fromCache: boolean;
  setSaved: (saved: boolean) => void;
  signedOut: boolean;
} {
  const api = useNewsApi();
  const [item, setItem] = useState<NewsItemFull | null>(null);
  const [status, setStatus] = useState<ItemStatus>("loading");
  const [fromCache, setFromCache] = useState(false);

  useEffect(() => {
    if (!id) return;
    let cancelled = false;
    setItem(null);
    setStatus("loading");
    setFromCache(false);
    void (async () => {
      const cached = await getCached(id);
      if (cancelled) return;
      if (cached) {
        setItem(cached.item);
        setStatus("ready");
        setFromCache(true);
      }
      if (!api) {
        if (!cached) setStatus("error");
        return;
      }
      try {
        const res = await api.item(id);
        if (cancelled) return;
        if (res.ok) {
          setItem(res.value);
          setStatus("ready");
          setFromCache(false);
          void cacheItem(res.value);
        } else if (!cached) setStatus("error");
      } catch {
        if (!cancelled && !cached) setStatus("error");
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [id, api]);

  return { item, status, fromCache, setSaved: (saved) => setItem((it) => (it ? { ...it, saved } : it)), signedOut: api === null };
}

export function useBack(fallback: string): () => void {
  const navigate = useNavigate();
  return () => {
    const idx = (window.history.state as { idx?: number } | null)?.idx ?? 0;
    if (idx > 0) void navigate(-1);
    else void navigate(fallback, { replace: true });
  };
}
