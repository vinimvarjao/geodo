import { CRYSTAL_JSON_SCHEMA } from "@geodo/core";
import { resources, type Locale } from "@geodo/i18n";

export const MAX_URL_LENGTH = 8000;

export type AiProvider = "claude" | "chatgpt";

export const AI_ENDPOINTS: Record<AiProvider, string> = {
  claude: "https://claude.ai/new",
  chatgpt: "https://chatgpt.com/",
};

export interface PromptInput {
  lang: Locale;
  sourceTitle: string;
  prompt: "recall" | "feynman" | "free";
  text: string;
}

/** JSON string literal that cannot close or open an HTML-like tag inside the prompt. */
function quote(value: string): string {
  return JSON.stringify(value).replace(/</g, "\\u003c").replace(/>/g, "\\u003e");
}

export function buildPrompt({ lang, sourceTitle, prompt, text }: PromptInput): string {
  const s = resources[lang].translation.crystallize.ai;
  return [
    s.role,
    `${s.source} ${quote(sourceTitle)}`,
    s.mode[prompt],
    s.reflectionIntro,
    `<reflection>\n${quote(text)}\n</reflection>`,
    s.instructions,
    s.language,
    `${s.schema}\n${JSON.stringify(CRYSTAL_JSON_SCHEMA, null, 2)}`,
  ].join("\n\n");
}

export interface AiLink {
  url: string;
  /** True when the prompt did not fit in the URL and only lives in the clipboard. */
  clipboardOnly: boolean;
}

export function buildAiLink(provider: AiProvider, prompt: string): AiLink {
  const base = AI_ENDPOINTS[provider];
  const url = `${base}?q=${encodeURIComponent(prompt)}`;
  return url.length > MAX_URL_LENGTH ? { url: base, clipboardOnly: true } : { url, clipboardOnly: false };
}
