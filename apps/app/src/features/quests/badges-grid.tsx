import type { BadgeProgress } from "@geodo/core";
import { useTranslation } from "@geodo/i18n";
import { cn } from "@geodo/ui";
import type { ReactElement } from "react";
import { useLive } from "../../data/live";
import { loadBadges } from "./quests-data";

const BADGE_KEYS = {
  first_crystal: { name: "badges.first_crystal.name", hint: "badges.first_crystal.hint" },
  explainer: { name: "badges.explainer.name", hint: "badges.explainer.hint" },
  voice: { name: "badges.voice.name", hint: "badges.voice.hint" },
  reviewer: { name: "badges.reviewer.name", hint: "badges.reviewer.hint" },
  consistency: { name: "badges.consistency.name", hint: "badges.consistency.hint" },
} as const;

function Crystal({ earned, size = 36 }: { earned: boolean; size?: number }): ReactElement {
  return (
    <svg aria-hidden="true" width={size} height={size} viewBox="0 0 44 44">
      <path d="M22 4l10 12-10 24L12 16z" fill={earned ? "#14b8a6" : "#c7ccd1"} />
      <path d="M22 4l10 12H12z" fill={earned ? "#5eead4" : "#dde1e5"} />
      <path d="M22 16l10 0-10 24z" fill={earned ? "#0f766e" : "#aeb4ba"} />
    </svg>
  );
}

function BadgeItem({ badge, chip = false }: { badge: BadgeProgress; chip?: boolean }): ReactElement {
  const { t, i18n } = useTranslation();
  const keys = BADGE_KEYS[badge.id as keyof typeof BADGE_KEYS];
  const earned = badge.earnedAt !== null;
  const name = t(keys.name);
  const hint = t(keys.hint, { target: badge.target });
  const tier = badge.tier ? t("badges.tier", { tier: badge.tier }) : null;
  const status = earned
    ? t("badges.earnedOn", { date: new Date(badge.earnedAt ?? 0).toLocaleDateString(i18n.language) })
    : t("badges.lockedProgress", { progress: badge.progress, target: badge.target });
  return (
    <li
      aria-label={`${name}${tier ? `, ${tier}` : ""}. ${hint} ${status}`}
      className={cn(
        "flex flex-col items-center gap-1 rounded-2xl border bg-surface p-2 text-center",
        chip && "w-24 shrink-0 snap-start",
        earned ? "border-accent" : "border-line text-muted",
      )}
    >
      <Crystal earned={earned} />
      <span aria-hidden="true" className="line-clamp-2 min-h-8 w-full text-xs leading-4 font-semibold [overflow-wrap:anywhere]">
        {name}
      </span>
      <span aria-hidden="true" className="text-xs leading-4">
        {earned ? (tier ?? t("badges.earned")) : tier ? `${tier} · ${badge.progress}/${badge.target}` : `${badge.progress}/${badge.target}`}
      </span>
    </li>
  );
}

/** Compact 3-column grid of every badge. */
export function BadgesGrid(): ReactElement | null {
  const { t } = useTranslation();
  const badges = useLive(loadBadges);
  if (!badges) return null;
  return (
    <section aria-label={t("badges.title")}>
      <ul className="m-0 grid list-none grid-cols-3 gap-2 p-0 sm:grid-cols-4">
        {badges.map((b) => (
          <BadgeItem key={`${b.id}-${b.tier ?? 0}`} badge={b} />
        ))}
      </ul>
    </section>
  );
}

/** Horizontal snap row of compact badge chips. */
export function BadgesRow(): ReactElement | null {
  const { t } = useTranslation();
  const badges = useLive(loadBadges);
  if (!badges) return null;
  return (
    <ul
      aria-label={t("badges.title")}
      className="-mx-5 my-0 flex list-none snap-x scroll-px-5 gap-2 overflow-x-auto px-5 pb-1 [scrollbar-width:none]"
    >
      {badges.map((b) => (
        <BadgeItem key={`${b.id}-${b.tier ?? 0}`} badge={b} chip />
      ))}
    </ul>
  );
}
