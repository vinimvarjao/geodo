import type { ApiError } from "@geodo/client";
import { App as CapApp } from "@capacitor/app";
import { Capacitor } from "@capacitor/core";
import { liveQuery } from "dexie";
import { db } from "../../data/db";
import { getDeviceId } from "../../data/device";
import { publishDeviceName } from "../../data/settings";
import { syncCycle } from "../../data/sync";
import { describeDevice } from "../auth/device-info";
import { getServerUrl, makeClient, setAccount, tokenStore } from "../auth/session";
import { downloadBookFile, syncFiles } from "./file-sync";
import { getSyncState, patchSyncState } from "./sync-store";
import { sendSync } from "./transport";

const DEBOUNCE_MS = 3000;
const INTERVAL_MS = 5 * 60_000;
const BACKOFF_BASE_MS = 5000;
const BACKOFF_MAX_MS = 5 * 60_000;

let inFlight: Promise<void> | null = null;
let rerun = false;
let failures = 0;
let retryTimer: number | undefined;

export function backoffDelay(failureCount: number): number {
  return Math.min(BACKOFF_MAX_MS, BACKOFF_BASE_MS * 2 ** Math.max(0, failureCount - 1));
}

function scheduleRetry(): void {
  window.clearTimeout(retryTimer);
  retryTimer = window.setTimeout(() => void syncNow(), backoffDelay(failures));
}

function fail(error: ApiError): void {
  failures++;
  if (error.kind === "network") patchSyncState({ status: "offline", error: null });
  else patchSyncState({ status: "error", error: error.code });
  scheduleRetry();
}

async function signOutLocally(): Promise<void> {
  await tokenStore.set(null);
  setAccount(null);
  patchSyncState({ status: "signed-out", signedIn: false, error: null, transfer: null });
}

async function runOnce(): Promise<void> {
  const token = await tokenStore.get();
  if (!token) {
    patchSyncState({ status: "signed-out", signedIn: false });
    return;
  }
  if (navigator.onLine === false) {
    patchSyncState({ status: "offline", signedIn: true });
    return;
  }
  patchSyncState({ status: "syncing", signedIn: true, error: null });
  const baseUrl = getServerUrl();
  const client = makeClient(baseUrl);
  const deviceId = getDeviceId();
  try {
    await publishDeviceName(deviceId, (await describeDevice()).deviceName);
    const res = await syncCycle({ deviceId, sync: (req) => sendSync(client, baseUrl, token, req) });
    if (!res.ok) {
      if (res.error.status === 401) return await signOutLocally();
      return fail(res.error);
    }
    const files = await syncFiles(client);
    if (!files.ok) {
      if (files.error.status === 401) return await signOutLocally();
      return fail(files.error);
    }
    failures = 0;
    window.clearTimeout(retryTimer);
    patchSyncState({ status: "idle", lastSyncedAt: Date.now(), error: null });
  } catch (err) {
    failures++;
    patchSyncState({ status: "error", error: err instanceof Error ? err.message : "unknown" });
    scheduleRetry();
  }
}

/** Single-flight: concurrent calls share one run, and a call during a run schedules exactly one follow-up. */
export function syncNow(): Promise<void> {
  if (inFlight) {
    rerun = true;
    return inFlight;
  }
  inFlight = (async () => {
    do {
      rerun = false;
      await runOnce();
    } while (rerun);
  })().finally(() => {
    inFlight = null;
  });
  return inFlight;
}

export async function downloadBook(bookId: string, onProgress?: (received: number, total: number) => void) {
  const book = await db.books.get(bookId);
  if (!book) return { ok: false as const, error: { kind: "http", status: 404, code: "not_found" } satisfies ApiError };
  return downloadBookFile(book, getServerUrl(), onProgress);
}

/** Downloads every book whose file is not stored on this device. */
export async function downloadAllBooks(): Promise<number> {
  const books = (await db.books.toArray()).filter((b) => !b.deletedAt);
  const have = new Set(await db.files.toCollection().primaryKeys());
  const missing = books.filter((b) => !have.has(b.sha256));
  let done = 0;
  patchSyncState({ bulk: { done, total: missing.length } });
  try {
    for (const book of missing) {
      const res = await downloadBookFile(book, getServerUrl(), (sent, total) =>
        patchSyncState({ transfer: { kind: "download", bookId: book.id, title: book.title, sent, total } }),
      );
      if (!res.ok) break;
      done++;
      patchSyncState({ bulk: { done, total: missing.length } });
    }
  } finally {
    patchSyncState({ transfer: null });
    setTimeout(() => patchSyncState({ bulk: null }), 3000);
  }
  return done;
}

async function dirtyFingerprint(): Promise<string> {
  const [books, positions, annotations, settings, events] = await Promise.all([
    db.books.where("dirty").equals(1).toArray(),
    db.positions.where("dirty").equals(1).toArray(),
    db.annotations.where("dirty").equals(1).toArray(),
    db.settings.where("dirty").equals(1).toArray(),
    db.events.where("dirty").equals(1).count(),
  ]);
  const hlcs = [...books, ...positions, ...annotations, ...settings].map((r) => r.hlc);
  const total = hlcs.length + events;
  return total === 0 ? "" : `${total}:${hlcs.reduce((m, h) => (h > m ? h : m), "")}`;
}

/** Wires every sync trigger; returns a cleanup function. */
export function startSync(): () => void {
  const cleanups: (() => void)[] = [];
  void Promise.resolve(tokenStore.get()).then((token) => {
    patchSyncState({ signedIn: Boolean(token), status: token ? "idle" : "signed-out" });
    if (token) void syncNow();
  });

  const trigger = () => void syncNow();
  const onVisible = () => document.visibilityState === "visible" && trigger();
  const onOffline = () => getSyncState().signedIn && patchSyncState({ status: "offline" });
  window.addEventListener("focus", trigger);
  window.addEventListener("online", trigger);
  window.addEventListener("offline", onOffline);
  document.addEventListener("visibilitychange", onVisible);
  cleanups.push(() => {
    window.removeEventListener("focus", trigger);
    window.removeEventListener("online", trigger);
    window.removeEventListener("offline", onOffline);
    document.removeEventListener("visibilitychange", onVisible);
  });

  const interval = window.setInterval(() => document.visibilityState === "visible" && trigger(), INTERVAL_MS);
  cleanups.push(() => window.clearInterval(interval));

  if (Capacitor.isNativePlatform()) {
    const handle = CapApp.addListener("appStateChange", (s) => s.isActive && trigger());
    cleanups.push(() => void handle.then((h) => h.remove()));
  }

  let debounce: number | undefined;
  const sub = liveQuery(dirtyFingerprint).subscribe({
    next: (fp) => {
      if (!fp || !getSyncState().signedIn) return;
      window.clearTimeout(debounce);
      debounce = window.setTimeout(trigger, DEBOUNCE_MS);
    },
    error: (e) => console.error(e),
  });
  cleanups.push(() => {
    sub.unsubscribe();
    window.clearTimeout(debounce);
    window.clearTimeout(retryTimer);
  });
  return () => cleanups.forEach((c) => c());
}
