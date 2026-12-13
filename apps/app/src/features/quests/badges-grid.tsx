import type { BadgeProgress } from "@geodo/core";
import { useTranslation } from "@geodo/i18n";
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

function Crystal({ earned }: { earned: boolean }): ReactElement {
  return (
    <svg aria-hidden="true" width="44" height="44" viewBox="0 0 44 44">
      <path d="M22 4l10 12-10 24L12 16z" fill={earned ? "#14b8a6" : "#c7ccd1"} />
      <path d="M22 4l10 12H12z" fill={earned ? "#5eead4" : "#dde1e5"} />
      <path d="M22 16l10 0-10 24z" fill={earned ? "#0f766e" : "#aeb4ba"} />
    </svg>
  );
}

function BadgeItem({ badge }: { badge: BadgeProgress }): ReactElement {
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
      className={`flex flex-col items-center gap-1 rounded-xl border p-3 text-center ${
        earned ? "border-accent" : "border-line text-muted"
      }`}
    >
      <Crystal earned={earned} />
      <span aria-hidden="true" className="text-sm font-semibold">
        {name}
      </span>
      {tier && (
        <span aria-hidden="true" className="text-xs">
          {tier}
        </span>
      )}
      <span aria-hidden="true" className="text-xs">
        {earned ? t("badges.earned") : t("badges.progress", { progress: badge.progress, target: badge.target })}
      </span>
    </li>
  );
}

export function BadgesGrid(): ReactElement | null {
  const { t } = useTranslation();
  const badges = useLive(loadBadges);
  if (!badges) return null;
  return (
    <section aria-label={t("badges.title")}>
      <ul className="m-0 grid list-none grid-cols-2 gap-3 p-0 sm:grid-cols-3">
        {badges.map((b) => (
          <BadgeItem key={`${b.id}-${b.tier ?? 0}`} badge={b} />
        ))}
      </ul>
    </section>
  );
}
