export type Locale = "en" | "pt-br";
export const LOCALES: Locale[] = ["en", "pt-br"];
export const SITE = "https://geodo.forjacorp.com";
export const REPO = "https://github.com/vinimvarjao/geodo";
export const RELEASES = `${REPO}/releases/latest`;
export const APP_URL = "https://geodo-app.forjacorp.com";
export const API_URL = "https://geodo-api.forjacorp.com";
export const htmlLang: Record<Locale, string> = { en: "en", "pt-br": "pt-BR" };
export const ogLocale: Record<Locale, string> = { en: "en_US", "pt-br": "pt_BR" };

/** Path of a page for a locale, always with leading and trailing slash. */
export function path(locale: Locale, rest = ""): string {
  const base = locale === "en" ? "/" : "/pt-br/";
  return rest ? `${base}${rest.replace(/^\/|\/$/g, "")}/` : base;
}
export const abs = (p: string): string => new URL(p, SITE).href;
