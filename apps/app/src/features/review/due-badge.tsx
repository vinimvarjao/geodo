import { useTranslation } from "@geodo/i18n";
import { countDueCards } from "../../data/cards";
import { useLive } from "../../data/live";

export function useDueCount(): number {
  return useLive(() => countDueCards(Date.now())) ?? 0;
}

/** Small count bubble for navigation items; renders nothing when no card is due. */
export function DueBadge() {
  const { t } = useTranslation();
  const count = useDueCount();
  if (count === 0) return null;
  return (
    <span className="absolute -top-1 -right-2 flex min-w-5 items-center justify-center rounded-full bg-accent px-1 text-xs font-bold text-on-accent">
      <span aria-hidden="true">{count > 99 ? "99+" : count}</span>
      <span className="sr-only">{t("review.dueBadge", { count })}</span>
    </span>
  );
}
