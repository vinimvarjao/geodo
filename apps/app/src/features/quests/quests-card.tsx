import type { QuestProgress } from "@geodo/core";
import { useTranslation } from "@geodo/i18n";
import { Button, Card, CardTitle } from "@geodo/ui";
import { useState, type ReactElement } from "react";
import { Bolota } from "../../components/bolota";
import { useLive } from "../../data/live";
import { loadQuests } from "./quests-data";

const QUEST_TITLES = {
  daily_feynman: "quests.daily_feynman",
  daily_speak: "quests.daily_speak",
  daily_review: "quests.daily_review",
  weekly_sources: "quests.weekly_sources",
  weekly_full_days: "quests.weekly_full_days",
  weekly_review: "quests.weekly_review",
  monthly_synthesis: "quests.monthly_synthesis",
  monthly_crystals: "quests.monthly_crystals",
} as const;

const PERIODS = ["daily", "weekly", "monthly"] as const;

function QuestRow({ quest }: { quest: QuestProgress }): ReactElement {
  const { t } = useTranslation();
  const title = t(QUEST_TITLES[quest.id as keyof typeof QUEST_TITLES]);
  const label = quest.done
    ? t("quests.itemDone", { title, xp: quest.xp })
    : t("quests.item", { title, progress: quest.progress, target: quest.target, xp: quest.xp });
  const percent = Math.round((quest.progress / quest.target) * 100);
  return (
    <li className="flex flex-col gap-1">
      <span className="sr-only">{label}</span>
      <div aria-hidden="true" className="flex items-center gap-2">
        <span
          className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border text-xs font-bold ${
            quest.done ? "border-accent bg-accent text-white" : "border-line"
          }`}
        >
          {quest.done ? "✓" : ""}
        </span>
        <span className={`min-w-0 flex-1 text-sm ${quest.done ? "text-muted line-through" : ""}`}>{title}</span>
        <span className="shrink-0 text-xs font-semibold text-muted">{t("quests.xp", { xp: quest.xp })}</span>
      </div>
      {quest.target > 1 && !quest.done && (
        <div aria-hidden="true" className="ml-7 flex items-center gap-2">
          <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-line">
            <div className="h-full bg-accent" style={{ width: `${percent}%` }} />
          </div>
          <span className="text-xs text-muted">{t("quests.progress", { progress: quest.progress, target: quest.target })}</span>
        </div>
      )}
    </li>
  );
}

export function QuestsCard(): ReactElement | null {
  const { t } = useTranslation();
  const quests = useLive(loadQuests);
  const [all, setAll] = useState(false);
  if (!quests) return null;
  const dailyDone = quests.filter((q) => q.period === "daily").every((q) => q.done);
  return (
    <Card className="flex flex-col gap-4">
      <div className="flex items-center gap-3">
        <Bolota state={dailyDone ? "shining" : "open"} size={48} />
        <CardTitle>{t("quests.title")}</CardTitle>
      </div>
      {PERIODS.filter((period) => all || period === "daily").map((period) => (
        <section key={period} aria-label={t(`quests.${period}`)} className="flex flex-col gap-2">
          <h3 className="m-0 text-xs font-bold uppercase tracking-wide text-muted">{t(`quests.${period}`)}</h3>
          <ul className="m-0 flex list-none flex-col gap-3 p-0">
            {quests
              .filter((q) => q.period === period)
              .map((q) => (
                <QuestRow key={q.id} quest={q} />
              ))}
          </ul>
        </section>
      ))}
      <Button variant="ghost" aria-expanded={all} onClick={() => setAll((v) => !v)} className="-my-2 self-center text-action">
        {t(all ? "quests.showLess" : "quests.showAll")}
      </Button>
    </Card>
  );
}
