import { Readability } from "@mozilla/readability";
import { parseHTML } from "linkedom";
import { gatedFetch } from "./http.js";
import { robotsAllows } from "./robots.js";
import { countWords, htmlToText, sanitizeHtml } from "./sanitize.js";

export const PAGE_MAX_BYTES = 3 * 1024 * 1024;
const MIN_WORDS = 30;
const PAYWALL_WORDS = 80;

export interface Extracted {
  contentHtml: string;
  contentText: string;
  wordCount: number;
  imageUrl: string | null;
}

/** Readability over linkedom, then allowlist sanitization. Returns null when no article body is found. */
export function extractArticle(html: string, pageUrl: string): Extracted | null {
  const { document } = parseHTML(html);
  // Readability resolves relative URLs through documentURI/baseURI.
  try {
    Object.defineProperty(document, "documentURI", { value: pageUrl, configurable: true });
  } catch {
    /* read-only on some builds */
  }
  const og = document.querySelector("meta[property='og:image']")?.getAttribute("content") ?? null;
  const article = new Readability(document as never, { charThreshold: 200, keepClasses: false }).parse();
  if (!article?.content) return null;
  const contentHtml = sanitizeHtml(article.content, pageUrl);
  const contentText = htmlToText(contentHtml);
  let imageUrl: string | null = null;
  if (og) {
    try {
      imageUrl = new URL(og, pageUrl).toString();
    } catch {
      /* ignore */
    }
  }
  return { contentHtml, contentText, wordCount: countWords(contentText), imageUrl };
}

export type ExtractOutcome =
  | { status: "ok"; data: Extracted }
  | { status: "skipped" }
  | { status: "failed"; reason: string };

/**
 * Decides what to store for an article. Paywalled pages (source flag, or an
 * extract much shorter than the feed summary) keep only title/summary/link.
 */
export function judgeExtraction(data: Extracted | null, summary: string | null): ExtractOutcome {
  if (!data || data.wordCount < MIN_WORDS) return { status: "failed", reason: "no_content" };
  const summaryWords = countWords(summary ?? "");
  if (data.wordCount < PAYWALL_WORDS && summaryWords > data.wordCount) return { status: "skipped" };
  return { status: "ok", data };
}

export async function fetchAndExtract(url: string, summary: string | null): Promise<ExtractOutcome> {
  if (!(await robotsAllows(url))) return { status: "failed", reason: "robots_disallowed" };
  let res;
  try {
    res = await gatedFetch(url, { maxBytes: PAGE_MAX_BYTES, accept: "text/html,application/xhtml+xml" });
  } catch (err) {
    return { status: "failed", reason: err instanceof Error ? err.message : "fetch_error" };
  }
  if (!res.ok) return { status: "failed", reason: `http_${res.status}` };
  if (res.contentType && !/html|xml/i.test(res.contentType)) return { status: "failed", reason: "not_html" };
  try {
    return judgeExtraction(extractArticle(res.text, res.finalUrl || url), summary);
  } catch {
    return { status: "failed", reason: "parse_error" };
  }
}
