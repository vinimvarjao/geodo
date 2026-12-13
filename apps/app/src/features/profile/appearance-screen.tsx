import { useTranslation } from "@geodo/i18n";
import { LanguageSwitcher } from "../../components/language-switcher";
import { SubpageHeader } from "../../components/settings";
import { ThemeSwitcher } from "../../components/theme-switcher";

export function AppearanceScreen() {
  const { t } = useTranslation();
  return (
    <section className="flex flex-col gap-6">
      <SubpageHeader title={t("profile.appearance")} />
      <ThemeSwitcher />
      <LanguageSwitcher />
    </section>
  );
}
