import type { Position } from "./types";

export const AHEAD_THRESHOLD = 0.01;

/**
 * Another device's position worth offering to jump to: more than 1% further along
 * than this device's own position, and written more recently.
 */
export function findAheadPosition(positions: readonly Position[], deviceId: string): Position | undefined {
  const own = positions.find((p) => p.deviceId === deviceId);
  if (!own) return undefined;
  return positions
    .filter((p) => p.deviceId !== deviceId && p.progress > own.progress + AHEAD_THRESHOLD && p.hlc > own.hlc)
    .sort((a, b) => (a.hlc < b.hlc ? 1 : -1))[0];
}

/** Position to open at: this device's own, otherwise the newest from any device. */
export function pickInitialPosition(positions: readonly Position[], deviceId: string): Position | undefined {
  return (
    positions.find((p) => p.deviceId === deviceId) ??
    [...positions].sort((a, b) => (a.hlc < b.hlc ? 1 : -1))[0]
  );
}
