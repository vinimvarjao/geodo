import { useTranslation } from "@geodo/i18n";
import { useTheme, type ThemePreference } from "../lib/theme";
import { Segmented } from "./segmented";

const options: { value: ThemePreference; key: "themeSystem" | "themeLight" | "themeDark" | "themeSepia" }[] = [
  { value: "system", key: "themeSystem" },
  { value: "light", key: "themeLight" },
  { value: "dark", key: "themeDark" },
  { value: "sepia", key: "themeSepia" },
];

export function ThemeSwitcher() {
  const { t } = useTranslation();
  const { preference, setPreference } = useTheme();
  return (
    <Segmented
      legend={t("settings.theme")}
      value={preference}
      onChange={setPreference}
      options={options.map((o) => ({ value: o.value, label: t(`settings.${o.key}`) }))}
    />
  );
}
