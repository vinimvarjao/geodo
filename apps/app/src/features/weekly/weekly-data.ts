import { appendEvent, loadGeodoEvents } from "../../data/events";
import { createReflection } from "../../data/reflections";
import { setSetting } from "../../data/settings";
import { hasWeeklyReview, weekBounds } from "./week";

export const WEEKLY_GOAL_DAYS_KEY = "weekly.goalDays";
export const WEEKLY_TIME_KEY = "weekly.time";

export interface WeeklyReviewInput {
  goalDays: number;
  time: string;
  sentences: readonly string[];
  lang: "pt-BR" | "en";
  /** Title prefix for the saved reflection, e.g. "Revisão semanal". */
  titlePrefix: string;
}

export type FinishResult = { ok: true } | { ok: false; reason: "duplicate" };

/** Saves the goals and the picked sentences, then records the weekly_review event once per ISO week. */
export async function finishWeeklyReview(input: WeeklyReviewInput, timezone: string, at = Date.now()): Promise<FinishResult> {
  if (hasWeeklyReview(await loadGeodoEvents(), at, timezone)) return { ok: false, reason: "duplicate" };
  const goalDays = Math.min(7, Math.max(0, Math.round(input.goalDays)));
  await setSetting(WEEKLY_GOAL_DAYS_KEY, goalDays);
  await setSetting(WEEKLY_TIME_KEY, input.time);
  const sentences = input.sentences.map((s) => s.trim()).filter(Boolean);
  if (sentences.length > 0) {
    await createReflection(
      {
        sourceType: "other",
        sourceId: null,
        sourceTitle: `${input.titlePrefix} ${weekBounds(at, timezone).key}`,
        prompt: "free",
        text: sentences.join("\n"),
        inputMode: "text",
        audioSeconds: null,
        lang: input.lang,
      },
      undefined,
      at,
    );
  }
  await appendEvent({ type: "weekly_review", at });
  return { ok: true };
}
