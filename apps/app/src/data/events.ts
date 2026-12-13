import type { GeodoEvent } from "@geodo/core";
import { db } from "./db";
import { getDeviceId } from "./device";

export async function appendEvent(event: GeodoEvent): Promise<void> {
  const { type, at, ...payload } = event;
  await db.events.add({ id: crypto.randomUUID(), type, payload, at, deviceId: getDeviceId(), dirty: 1 });
}

export async function loadGeodoEvents(): Promise<GeodoEvent[]> {
  const rows = await db.events.orderBy("at").toArray();
  return rows.map((r) => ({ ...r.payload, type: r.type, at: r.at }) as GeodoEvent);
}

export async function recordReadingSession(bookId: string, minutes: number, at = Date.now()): Promise<void> {
  if (minutes < 1) return;
  await appendEvent({ type: "reading_session", at, minutes, sourceType: "book", sourceId: bookId });
}
