import { useTranslation } from "@geodo/i18n";
import { Card } from "@geodo/ui";
import { Bolota, type BolotaState } from "../components/bolota";
import { LanguageSwitcher } from "../components/language-switcher";
export { CrystallizeScreen } from "../features/crystallize/crystallize-screen";
import { HabitSettings } from "../features/habits/habit-settings";
import { SyncSection } from "../features/sync/sync-section";
import { ThemeSwitcher } from "../components/theme-switcher";

type Section = "profile";

function Screen({ section, bolota, children }: { section: Section; bolota: BolotaState; children?: React.ReactNode }) {
  const { t } = useTranslation();
  return (
    <section className="flex flex-col gap-5">
      <h1 className="text-3xl font-bold">{t(`${section}.title`)}</h1>
      <Card className="flex flex-col items-center gap-3 text-center">
        <Bolota state={bolota} />
        <p className="text-muted">{t(`${section}.subtitle`)}</p>
      </Card>
      {children}
    </section>
  );
}

export function ProfileScreen() {
  return (
    <Screen section="profile" bolota="open">
      <Card>
        <SyncSection />
      </Card>
      <HabitSettings />
      <Card className="flex flex-col gap-5">
        <ThemeSwitcher />
        <LanguageSwitcher />
      </Card>
    </Screen>
  );
}
