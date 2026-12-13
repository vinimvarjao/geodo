import { useTranslation, type Locale } from "@geodo/i18n";
import { cn } from "@geodo/ui";

const options: { value: Locale; key: "languagePt" | "languageEn" }[] = [
  { value: "pt-BR", key: "languagePt" },
  { value: "en", key: "languageEn" },
];

export function LanguageSwitcher() {
  const { t, i18n } = useTranslation();
  return (
    <fieldset className="m-0 border-0 p-0">
      <legend className="mb-2 font-semibold">{t("settings.language")}</legend>
      <div className="flex flex-wrap gap-2">
        {options.map((o) => (
          <button
            key={o.value}
            type="button"
            lang={o.value}
            aria-pressed={i18n.language === o.value}
            onClick={() => void i18n.changeLanguage(o.value)}
            className={cn(
              "min-h-touch rounded-full border border-line px-4 font-semibold",
              i18n.language === o.value ? "border-action bg-action text-on-action" : "bg-surface text-fg",
            )}
          >
            {t(`settings.${o.key}`)}
          </button>
        ))}
      </div>
    </fieldset>
  );
}
