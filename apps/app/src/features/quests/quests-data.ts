import { computeBadges, computeQuests, type BadgeProgress, type QuestProgress } from "@geodo/core";
import { loadGeodoEvents } from "../../data/events";

export async function loadQuests(): Promise<QuestProgress[]> {
  const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
  return computeQuests(await loadGeodoEvents(), Date.now(), { timezone });
}

export async function loadBadges(): Promise<BadgeProgress[]> {
  const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
  return computeBadges(await loadGeodoEvents(), Date.now(), { timezone });
}
