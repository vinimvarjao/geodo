import { useMemo } from "react";
import { getAccount, makeClient, getServerUrl } from "../auth/session";
import { useSyncState } from "../sync/sync-store";
import { createFakeNews, type NewsApi } from "./fake-client";

const DEMO_KEY = "geodo.demoNews";

/** Demo mode serves an in-memory fake instead of the server: `?demo-news` or VITE_DEMO_NEWS=1. */
export function isDemoNews(): boolean {
  try {
    if ((import.meta.env as Record<string, string | undefined>).VITE_DEMO_NEWS === "1") return true;
    if (new URLSearchParams(location.search).has("demo-news")) sessionStorage.setItem(DEMO_KEY, "1");
    return sessionStorage.getItem(DEMO_KEY) === "1";
  } catch {
    return false;
  }
}

let demoApi: NewsApi | null = null;
let realKey = "";
let realApi: NewsApi | null = null;

/** Current news API, or null while signed out. */
export function getNewsApi(): NewsApi | null {
  if (isDemoNews()) return (demoApi ??= createFakeNews({ latencyMs: 250 }).api);
  if (!getAccount()) return null;
  const key = getServerUrl();
  if (!realApi || realKey !== key) {
    realKey = key;
    realApi = makeClient(key).news;
  }
  return realApi;
}

export function useNewsApi(): NewsApi | null {
  const { signedIn } = useSyncState();
  return useMemo(() => getNewsApi(), [signedIn]);
}

// Remember `?demo-news` for the rest of the session as soon as the app loads.
void isDemoNews();
