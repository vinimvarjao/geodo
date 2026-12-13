import { getDeviceId } from "./device";

const MS_WIDTH = 15;
const COUNTER_WIDTH = 5;

export interface ParsedHlc {
  ms: number;
  counter: number;
  deviceId: string;
}

export function formatHlc({ ms, counter, deviceId }: ParsedHlc): string {
  return `${String(ms).padStart(MS_WIDTH, "0")}-${String(counter).padStart(COUNTER_WIDTH, "0")}-${deviceId}`;
}

export function parseHlc(value: string): ParsedHlc | null {
  const m = /^(\d{15})-(\d{5})-(.+)$/.exec(value);
  if (!m) return null;
  return { ms: Number(m[1]), counter: Number(m[2]), deviceId: m[3] as string };
}

export interface Hlc {
  now(): string;
  receive(remote: string): string;
}

export function createHlc(deviceId: string, wall: () => number = Date.now): Hlc {
  let ms = 0;
  let counter = 0;
  const tick = (remote?: ParsedHlc): string => {
    const physical = wall();
    const prevMs = ms;
    ms = Math.max(prevMs, physical, remote?.ms ?? 0);
    if (ms === prevMs && remote && ms === remote.ms) counter = Math.max(counter, remote.counter) + 1;
    else if (ms === prevMs) counter += 1;
    else if (remote && ms === remote.ms) counter = remote.counter + 1;
    else counter = 0;
    return formatHlc({ ms, counter, deviceId });
  };
  return {
    now: () => tick(),
    receive: (remote) => tick(parseHlc(remote) ?? undefined),
  };
}

let shared: Hlc | null = null;
function clock(): Hlc {
  shared ??= createHlc(getDeviceId());
  return shared;
}

export const now = (): string => clock().now();
export const receive = (remote: string): string => clock().receive(remote);
