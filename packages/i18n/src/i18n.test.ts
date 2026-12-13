import { describe, expect, it } from "vitest";
import { createI18n, resolveLocale } from "./index";
import { en } from "./locales/en";
import { ptBR } from "./locales/pt-BR";

function keys(obj: object, prefix = ""): string[] {
  return Object.entries(obj).flatMap(([k, v]) =>
    typeof v === "object" ? keys(v, `${prefix}${k}.`) : [`${prefix}${k}`],
  );
}

describe("i18n", () => {
  it("keeps dictionaries in sync", () => {
    expect(keys(en)).toEqual(keys(ptBR));
  });
  it("resolves locales", () => {
    expect(resolveLocale("en-US")).toBe("en");
    expect(resolveLocale("pt")).toBe("pt-BR");
    expect(resolveLocale("fr")).toBe("pt-BR");
  });
  it("switches language", async () => {
    const i = createI18n({ lng: "pt-BR" });
    expect(i.t("nav.today")).toBe("Hoje");
    await i.changeLanguage("en");
    expect(i.t("nav.today")).toBe("Today");
  });
});
