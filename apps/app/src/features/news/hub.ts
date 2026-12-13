import type { NewsSignalType } from "@geodo/client";
import { useCallback, useEffect, useRef } from "react";
import { getNewsApi } from "./client";
import { ImpressionTracker, SignalQueue } from "./signals";

const FLUSH_MS = 5000;

export const signalQueue = new SignalQueue(async (batch) => {
  const api = getNewsApi();
  if (!api) return false;
  const res = await api.signals(batch);
  return res.ok;
});

let timer: ReturnType<typeof setTimeout> | undefined;
let listening = false;

function scheduleFlush() {
  if (timer !== undefined) return;
  timer = setTimeout(() => {
    timer = undefined;
    void signalQueue.flush();
  }, FLUSH_MS);
}

function ensureListeners() {
  if (listening || typeof document === "undefined") return;
  listening = true;
  const flush = () => void signalQueue.flush();
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") flush();
  });
  window.addEventListener("pagehide", flush);
  window.addEventListener("online", flush);
}

/** Queues a signal; batches go out every few seconds, when full, or when the page is hidden. */
export function sendSignal(type: NewsSignalType, itemId: string, value?: number): void {
  if (!getNewsApi()) return;
  ensureListeners();
  signalQueue.push(type, itemId, value);
  if (signalQueue.full) void signalQueue.flush();
  else scheduleFlush();
}

export function flushSignals(): Promise<void> {
  return signalQueue.flush();
}

/** Returns a ref-callback factory: elements that stay at least half visible for a second emit `impression`. */
export function useImpressions(): (id: string) => (el: HTMLElement | null) => void {
  const tracker = useRef(new ImpressionTracker());
  const ids = useRef(new WeakMap<Element, string>());
  const observer = useRef<IntersectionObserver | null>(null);
  const elements = useRef(new Map<string, Element>());

  useEffect(() => {
    const t = tracker.current;
    const io = new IntersectionObserver(
      (entries) => {
        const now = performance.now();
        for (const e of entries) {
          const id = ids.current.get(e.target);
          if (id) t.update(id, e.isIntersecting ? e.intersectionRatio : 0, now);
        }
      },
      { threshold: [0, 0.25, 0.5, 0.75, 1] },
    );
    observer.current = io;
    for (const el of elements.current.values()) io.observe(el);
    const interval = window.setInterval(() => {
      for (const [id, el] of elements.current) {
        if (!el.isConnected) {
          io.unobserve(el);
          elements.current.delete(id);
          t.forget(id);
        }
      }
      if (document.visibilityState !== "visible") return;
      for (const id of t.due(performance.now())) sendSignal("impression", id);
    }, 400);
    return () => {
      window.clearInterval(interval);
      io.disconnect();
      observer.current = null;
    };
  }, []);

  return useCallback((id: string) => {
    return (el: HTMLElement | null) => {
      if (!el) return;
      const prev = elements.current.get(id);
      if (prev === el) return;
      if (prev) observer.current?.unobserve(prev);
      tracker.current.forget(id);
      ids.current.set(el, id);
      elements.current.set(id, el);
      observer.current?.observe(el);
    };
  }, []);
}
