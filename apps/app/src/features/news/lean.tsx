import { useTranslation } from "@geodo/i18n";
import { cn } from "@geodo/ui";
import { biasForStep, leanStep, type LeanStep } from "./format";

const STEPS = [0, 1, 2, 3, 4] as const;

export function useLeanLabel(): (bias: number | null | undefined) => string {
  const { t } = useTranslation();
  return (bias) => {
    const step = leanStep(bias);
    return step === -1 ? t("news.lean.unknown") : t(`news.lean.steps.${step}`);
  };
}

/** Five-step scale; the current step is filled. Neutral color on purpose. */
export function LeanIcon({ bias, className }: { bias: number | null | undefined; className?: string }) {
  const { t } = useTranslation();
  const step = leanStep(bias);
  const label = useLeanLabel()(bias);
  return (
    <svg
      role="img"
      aria-label={t("news.lean.label", { lean: label })}
      viewBox="0 0 30 10"
      width={30}
      height={10}
      className={cn("shrink-0 text-muted", className)}
    >
      <title>{t("news.lean.label", { lean: label })}</title>
      {STEPS.map((s) => (
        <circle
          key={s}
          cx={3 + s * 6}
          cy={5}
          r={s === step ? 3 : 1.4}
          fill="currentColor"
          opacity={step < 0 ? 0.3 : s === step ? 1 : 0.4}
        />
      ))}
    </svg>
  );
}

/** Editable selector: five steps plus "not applicable". */
export function LeanPicker({ bias, onChange, label }: { bias: number | null; onChange: (bias: number | null) => void; label: string }) {
  const { t } = useTranslation();
  const current = leanStep(bias);
  const options: LeanStep[] = [0, 1, 2, 3, 4, -1];
  return (
    <div role="radiogroup" aria-label={label} className="flex gap-1 rounded-2xl border border-line bg-sunken p-1">
      {options.map((step) => {
        const selected = step === current;
        const full = step === -1 ? t("news.lean.unknown") : t(`news.lean.steps.${step}`);
        return (
          <button
            key={step}
            type="button"
            role="radio"
            aria-checked={selected}
            aria-label={full}
            onClick={() => onChange(biasForStep(step))}
            className={cn(
              "min-h-11 min-w-0 flex-1 rounded-xl px-0.5 text-[0.7rem] leading-tight font-semibold transition-colors",
              selected ? "bg-action text-on-action shadow-sm" : "text-fg",
            )}
          >
            {step === -1 ? t("news.lean.short.na") : t(`news.lean.short.${step}`)}
          </button>
        );
      })}
    </div>
  );
}
