import { db as defaultDb, type GeodoDb } from "./db";
import * as hlc from "./hlc";
import type { SettingRow } from "./types";

export async function getSetting<T>(key: string, store: GeodoDb = defaultDb): Promise<T | undefined> {
  return (await store.settings.get(key))?.value as T | undefined;
}

export async function setSetting(key: string, value: unknown, store: GeodoDb = defaultDb): Promise<void> {
  const row: SettingRow = { key, value, hlc: hlc.now(), dirty: 1 };
  await store.settings.put(row);
}

const DEVICE_KEY = "device:";

export interface DeviceSetting {
  name: string;
}

export async function deviceNames(store: GeodoDb = defaultDb): Promise<Map<string, string>> {
  const rows = await store.settings.where("key").startsWith(DEVICE_KEY).toArray();
  return new Map(
    rows.map((r) => [r.key.slice(DEVICE_KEY.length), (r.value as Partial<DeviceSetting> | null)?.name ?? ""] as const),
  );
}

/** Publishes this device's display name so other devices can label its reading position. */
export async function publishDeviceName(deviceId: string, name: string, store: GeodoDb = defaultDb): Promise<void> {
  const current = await getSetting<DeviceSetting>(`${DEVICE_KEY}${deviceId}`, store);
  if (current?.name === name) return;
  await setSetting(`${DEVICE_KEY}${deviceId}`, { name } satisfies DeviceSetting, store);
}
