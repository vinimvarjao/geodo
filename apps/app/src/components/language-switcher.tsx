import { useTranslation, type Locale } from "@geodo/i18n";
import { Segmented } from "./segmented";

const options: { value: Locale; key: "languagePt" | "languageEn" }[] = [
  { value: "pt-BR", key: "languagePt" },
  { value: "en", key: "languageEn" },
];

export function LanguageSwitcher() {
  const { t, i18n } = useTranslation();
  return (
    <Segmented<Locale>
      legend={t("settings.language")}
      value={i18n.language as Locale}
      onChange={(v) => void i18n.changeLanguage(v)}
      options={options.map((o) => ({ value: o.value, label: t(`settings.${o.key}`), lang: o.value }))}
    />
  );
}
