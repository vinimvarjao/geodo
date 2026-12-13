import { useTranslation } from "@geodo/i18n";
import { cn } from "@geodo/ui";
import { useTheme, type ThemePreference } from "../lib/theme";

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
    <fieldset className="m-0 border-0 p-0">
      <legend className="mb-2 font-semibold">{t("settings.theme")}</legend>
      <div className="flex flex-wrap gap-2">
        {options.map((o) => (
          <button
            key={o.value}
            type="button"
            aria-pressed={preference === o.value}
            onClick={() => setPreference(o.value)}
            className={cn(
              "min-h-touch rounded-full border border-line px-4 font-semibold",
              preference === o.value ? "border-action bg-action text-on-action" : "bg-surface text-fg",
            )}
          >
            {t(`settings.${o.key}`)}
          </button>
        ))}
      </div>
    </fieldset>
  );
}
