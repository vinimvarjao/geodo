import { useEffect, useRef } from "react";
import { recordReadingSession } from "../../data/events";
import { ReadingTracker } from "../../data/reading-tracker";

const TICK_MS = 60_000;
const FLUSH_EVERY_TICKS = 5;

/** Tracks active reading time and appends reading_session events. Returns a function to mark relocation activity. */
export function useReadingTime(bookId: string | undefined): () => void {
  const trackerRef = useRef<ReadingTracker>(null);
  useEffect(() => {
    if (!bookId) return;
    const tracker = new ReadingTracker(Date.now());
    trackerRef.current = tracker;
    const mark = () => tracker.activity(Date.now());
    const onVisibility = () => tracker.setVisible(document.visibilityState === "visible", Date.now());
    const flush = () => {
      const minutes = tracker.takeMinutes(Date.now());
      if (minutes >= 1) void recordReadingSession(bookId, minutes);
    };
    const activityEvents = ["pointerdown", "keydown", "wheel", "touchstart", "scroll"] as const;
    for (const ev of activityEvents) window.addEventListener(ev, mark, { passive: true, capture: true });
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("pagehide", flush);
    onVisibility();
    let ticks = 0;
    const interval = window.setInterval(() => {
      tracker.tick(Date.now());
      ticks += 1;
      if (ticks % FLUSH_EVERY_TICKS === 0) flush();
    }, TICK_MS);
    return () => {
      window.clearInterval(interval);
      for (const ev of activityEvents) window.removeEventListener(ev, mark, { capture: true });
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("pagehide", flush);
      flush();
      trackerRef.current = null;
    };
  }, [bookId]);
  return () => trackerRef.current?.activity(Date.now());
}
