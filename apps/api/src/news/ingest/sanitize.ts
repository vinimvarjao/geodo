import { parseHTML } from "linkedom";
import { canonicalizeUrl } from "./url.js";

/**
 * Allowlist sanitizer. The output is rebuilt from scratch (tag names and
 * attributes are re-serialized from the allowlist), so nothing from the input
 * markup survives unless it is explicitly permitted below.
 */

const KEEP = new Set([
  "p", "h2", "h3", "h4", "ul", "ol", "li", "blockquote", "a", "strong", "em", "b", "i", "br",
  "figure", "img", "figcaption", "pre", "code", "table", "thead", "tbody", "tfoot", "tr", "th", "td",
]);
const RENAME: Record<string, string> = { h1: "h2", h5: "h4", h6: "h4" };
const DROP_WITH_CONTENT = new Set([
  "script", "style", "iframe", "frame", "frameset", "object", "embed", "noscript", "template", "form", "svg", "math",
  "canvas", "audio", "video", "source", "button", "input", "select", "textarea", "link", "meta", "head", "title", "base",
  "applet", "dialog", "nav", "footer",
]);
const VOID = new Set(["br", "img"]);

const escText = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const escAttr = (s: string) => escText(s).replace(/"/g, "&quot;");

function absolute(raw: string | null | undefined, base: string | undefined, allowMailto: boolean): string | null {
  if (!raw) return null;
  const v = raw.trim();
  if (allowMailto && /^mailto:/i.test(v)) return v;
  if (!/^(https?:)?\/\//i.test(v) && !base) return null;
  try {
    const u = new URL(v, base);
    return u.protocol === "http:" || u.protocol === "https:" ? u.toString() : null;
  } catch {
    return null;
  }
}

function firstSrcset(srcset: string | null): string | null {
  const first = srcset?.split(",")[0]?.trim().split(/\s+/)[0];
  return first || null;
}

interface N {
  nodeType: number;
  nodeName: string;
  textContent: string | null;
  childNodes: ArrayLike<N>;
  getAttribute?(name: string): string | null;
}

function render(node: N, base: string | undefined): string {
  if (node.nodeType === 3) return escText(node.textContent ?? "");
  if (node.nodeType !== 1) return "";
  const raw = node.nodeName.toLowerCase();
  if (DROP_WITH_CONTENT.has(raw)) return "";
  const tag = RENAME[raw] ?? raw;
  const inner = () => Array.from(node.childNodes, (c) => render(c, base)).join("");
  if (!KEEP.has(tag)) return inner();
  const attr = (n: string) => node.getAttribute?.(n) ?? null;
  if (tag === "a") {
    const href = absolute(attr("href"), base, true);
    const body = inner();
    return href ? `<a href="${escAttr(href)}" rel="noopener noreferrer nofollow">${body}</a>` : body;
  }
  if (tag === "img") {
    const src = absolute(attr("src") ?? attr("data-src") ?? firstSrcset(attr("srcset")) ?? firstSrcset(attr("data-srcset")), base, false);
    if (!src) return "";
    const alt = attr("alt");
    return `<img src="${escAttr(src)}" alt="${escAttr(alt ?? "")}" loading="lazy">`;
  }
  if (VOID.has(tag)) return `<${tag}>`;
  return `<${tag}>${inner()}</${tag}>`;
}

export function sanitizeHtml(html: string, baseUrl?: string): string {
  const { document } = parseHTML(`<!doctype html><html><body>${html}</body></html>`);
  const body = document.body as unknown as N;
  return Array.from(body.childNodes, (c) => render(c, baseUrl)).join("").trim();
}

export function htmlToText(html: string): string {
  const { document } = parseHTML(`<!doctype html><html><body>${html}</body></html>`);
  for (const el of Array.from(document.querySelectorAll("script,style")) as { remove(): void; getAttribute(n: string): string | null }[]) el.remove();
  return (document.body.textContent ?? "").replace(/\s+/g, " ").trim();
}

export const countWords = (text: string): number => (text.trim() ? text.trim().split(/\s+/).length : 0);

/** Used when a feed item links to an image inside HTML. */
export function firstImage(html: string, base?: string): string | null {
  const m = /<img[^>]+src=["']([^"']+)["']/i.exec(html);
  return m?.[1] ? canonicalizeUrl(m[1], base) : null;
}
