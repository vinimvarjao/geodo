import { useTranslation } from "@geodo/i18n";
import { SubpageHeader } from "../../components/settings";
import { HabitSettings } from "../habits/habit-settings";

export function HabitsScreen() {
  const { t } = useTranslation();
  return (
    <section className="flex flex-col gap-5">
      <SubpageHeader title={t("habits.title")} />
      <HabitSettings />
    </section>
  );
}
