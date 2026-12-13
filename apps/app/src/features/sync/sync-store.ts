import { useSyncExternalStore } from "react";

export type SyncStatus = "idle" | "syncing" | "offline" | "error" | "signed-out";

export interface Transfer {
  kind: "upload" | "download";
  bookId: string;
  title: string;
  sent: number;
  total: number;
}

export interface SyncState {
  status: SyncStatus;
  lastSyncedAt: number | null;
  error: string | null;
  transfer: Transfer | null;
  bulk: { done: number; total: number } | null;
  signedIn: boolean;
}

const LAST_KEY = "geodo.lastSyncedAt";

function loadLast(): number | null {
  const n = Number(localStorage.getItem(LAST_KEY));
  return Number.isFinite(n) && n > 0 ? n : null;
}

let state: SyncState = {
  status: "signed-out",
  lastSyncedAt: loadLast(),
  error: null,
  transfer: null,
  bulk: null,
  signedIn: false,
};
const listeners = new Set<() => void>();

export const getSyncState = (): SyncState => state;

export function patchSyncState(patch: Partial<SyncState>): void {
  state = { ...state, ...patch };
  if (patch.lastSyncedAt) localStorage.setItem(LAST_KEY, String(patch.lastSyncedAt));
  for (const l of listeners) l();
}

export function subscribeSyncState(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useSyncState(): SyncState {
  return useSyncExternalStore(subscribeSyncState, getSyncState, getSyncState);
}
