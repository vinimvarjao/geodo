import i18next, { type i18n } from "i18next";
import LanguageDetector from "i18next-browser-languagedetector";
import { initReactI18next } from "react-i18next";
import { en } from "./locales/en";
import { ptBR } from "./locales/pt-BR";
import type { Dictionary } from "./types";

export const locales = ["pt-BR", "en"] as const;
export type Locale = (typeof locales)[number];
export const defaultLocale: Locale = "pt-BR";
export const resources = {
  "pt-BR": { translation: ptBR satisfies Dictionary },
  en: { translation: en },
} as const;

declare module "i18next" {
  interface CustomTypeOptions {
    defaultNS: "translation";
    resources: { translation: Dictionary };
  }
}

export function resolveLocale(input: string | undefined | null): Locale {
  if (!input) return defaultLocale;
  const lower = input.toLowerCase();
  if (lower.startsWith("en")) return "en";
  return "pt-BR";
}

export function createI18n(options: { lng?: Locale; detect?: boolean } = {}): i18n {
  const instance = i18next.createInstance();
  if (options.detect ?? !options.lng) instance.use(LanguageDetector);
  void instance.use(initReactI18next).init({
    resources,
    lng: options.lng,
    fallbackLng: defaultLocale,
    supportedLngs: [...locales],
    nonExplicitSupportedLngs: false,
    load: "currentOnly",
    interpolation: { escapeValue: false },
    detection: {
      order: ["localStorage", "navigator"],
      lookupLocalStorage: "geodo.locale",
      caches: ["localStorage"],
      convertDetectedLanguage: (lng: string) => resolveLocale(lng),
    },
  });
  return instance;
}

export { I18nextProvider, useTranslation } from "react-i18next";
export type { Dictionary };
