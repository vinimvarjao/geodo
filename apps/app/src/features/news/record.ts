import type { SourceType } from "@geodo/core";
import { appendEvent } from "../../data/events";

/** Counts reading/watching time toward the daily goal. */
export async function recordNewsSession(sourceType: Exclude<SourceType, "book">, sourceId: string, minutes: number, at = Date.now()): Promise<void> {
  if (minutes < 1) return;
  await appendEvent({ type: "reading_session", at, minutes, sourceType, sourceId });
}
