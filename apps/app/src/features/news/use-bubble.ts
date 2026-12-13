import type { BubbleReport } from "@geodo/client";
import { useEffect, useState } from "react";
import { useNewsApi } from "./client";

export function useBubble(days = 28): { report: BubbleReport | null; loading: boolean; signedIn: boolean } {
  const api = useNewsApi();
  const [report, setReport] = useState<BubbleReport | null>(null);
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    if (!api) return;
    let cancelled = false;
    setLoading(true);
    void api.bubble(days).then((r) => {
      if (cancelled) return;
      setReport(r.ok ? r.value : null);
      setLoading(false);
    });
    return () => {
      cancelled = true;
    };
  }, [api, days]);
  return { report, loading: api ? loading : false, signedIn: api !== null };
}
