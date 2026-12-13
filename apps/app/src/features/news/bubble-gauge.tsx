import { useTranslation } from "@geodo/i18n";

/** Horizontal gauge from "Varied" (0) to "Bubble" (1). Neutral colors. */
export function BubbleGauge({ index }: { index: number }) {
  const { t } = useTranslation();
  const pct = Math.round(Math.min(1, Math.max(0, index)) * 100);
  return (
    <div className="flex flex-col gap-1.5">
      <div
        role="meter"
        aria-label={t("news.bubble.gauge", { percent: pct })}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={pct}
        aria-valuetext={t("news.bubble.gauge", { percent: pct })}
        className="relative h-3 rounded-full"
        style={{ background: "linear-gradient(90deg, var(--action-soft), var(--accent))" }}
      >
        <span
          aria-hidden="true"
          className="absolute top-1/2 size-6 -translate-x-1/2 -translate-y-1/2 rounded-full border-4 border-surface bg-action shadow"
          style={{ left: `${pct}%` }}
        />
      </div>
      <div className="flex justify-between text-xs font-semibold text-muted" aria-hidden="true">
        <span>{t("news.bubble.varied")}</span>
        <span>{t("news.bubble.bubble")}</span>
      </div>
    </div>
  );
}
