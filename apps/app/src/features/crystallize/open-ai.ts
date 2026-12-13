import { Browser } from "@capacitor/browser";
import { Capacitor } from "@capacitor/core";
import { buildAiLink, buildPrompt, type AiProvider, type PromptInput } from "./prompt";

export type OpenAiOutcome = "opened" | "clipboardOnly" | "copyFailed";

async function copy(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

/** Copies the prompt and opens the assistant (native app link or browser tab). */
export async function openInAssistant(provider: AiProvider, input: PromptInput): Promise<OpenAiOutcome> {
  const prompt = buildPrompt(input);
  const link = buildAiLink(provider, prompt);
  const copied = await copy(prompt);
  if (!copied && link.clipboardOnly) return "copyFailed";
  if (Capacitor.isNativePlatform()) await Browser.open({ url: link.url });
  else window.open(link.url, "_blank", "noopener,noreferrer");
  return link.clipboardOnly ? "clipboardOnly" : "opened";
}
