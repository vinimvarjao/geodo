import { useEffect, useRef, useState } from "react";

const THRESHOLD = 64;

/** Touch pull-to-refresh at the top of the page; the visible Refresh button stays as the alternative. */
export function usePullToRefresh(onRefresh: () => void, enabled: boolean): { pull: number; pulling: boolean } {
  const [pull, setPull] = useState(0);
  const start = useRef<number | null>(null);
  const latest = useRef(onRefresh);
  latest.current = onRefresh;

  useEffect(() => {
    if (!enabled) return;
    const onStart = (e: TouchEvent) => {
      start.current = window.scrollY <= 0 && e.touches[0] ? e.touches[0].clientY : null;
    };
    const onMove = (e: TouchEvent) => {
      if (start.current === null || !e.touches[0]) return;
      const dy = e.touches[0].clientY - start.current;
      if (dy <= 0 || window.scrollY > 0) return setPull(0);
      setPull(Math.min(dy * 0.5, THRESHOLD * 1.5));
    };
    const onEnd = () => {
      setPull((p) => {
        if (p >= THRESHOLD) latest.current();
        return 0;
      });
      start.current = null;
    };
    window.addEventListener("touchstart", onStart, { passive: true });
    window.addEventListener("touchmove", onMove, { passive: true });
    window.addEventListener("touchend", onEnd);
    window.addEventListener("touchcancel", onEnd);
    return () => {
      window.removeEventListener("touchstart", onStart);
      window.removeEventListener("touchmove", onMove);
      window.removeEventListener("touchend", onEnd);
      window.removeEventListener("touchcancel", onEnd);
    };
  }, [enabled]);

  return { pull, pulling: start.current !== null && pull > 0 };
}
