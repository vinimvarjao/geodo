const TRACKING_PARAMS = new Set(["fbclid", "gclid", "dclid", "msclkid", "igshid", "mc_cid", "mc_eid", "ref_src", "_ga", "yclid", "at_medium", "at_campaign", "at_custom1", "at_custom2", "at_custom3", "at_custom4", "at_format", "ocid", "cmpid"]);

/** Some feeds wrap links in a redirector: `https://redir.example/x/*https://real.example/a`. */
function unwrapRedirector(raw: string): string {
  const i = raw.indexOf("*http");
  return i > 0 ? raw.slice(i + 1) : raw;
}

/** Canonical form used for dedupe: https/http only, no fragment, no tracking params, no AMP variants. */
export function canonicalizeUrl(raw: string, base?: string): string | null {
  let u: URL;
  try {
    u = new URL(unwrapRedirector(raw.trim()), base);
  } catch {
    return null;
  }
  if (u.protocol !== "http:" && u.protocol !== "https:") return null;
  u.hash = "";
  u.hostname = u.hostname.toLowerCase();
  for (const key of [...u.searchParams.keys()]) {
    if (key.startsWith("utm_") || TRACKING_PARAMS.has(key)) u.searchParams.delete(key);
  }
  for (const key of ["amp", "outputType"]) {
    const v = u.searchParams.get(key);
    if (key === "amp" ? v === "1" || v === "true" || v === "" : v === "amp") u.searchParams.delete(key);
  }
  if (u.hostname.startsWith("amp.")) u.hostname = u.hostname.slice(4);
  u.pathname = u.pathname.replace(/\/amp\/?$/i, "/").replace(/\.amp\.html$/i, ".html").replace(/\/amp\/(?=[^/])/i, "/");
  u.searchParams.sort();
  if (u.pathname.length > 1 && u.pathname.endsWith("/") && !u.search) u.pathname = u.pathname.replace(/\/+$/, "");
  return u.toString();
}

const PRIVATE_HOST = /^(localhost|.*\.localhost|.*\.local|.*\.internal)$/i;

/** Cheap SSRF guard on literal hosts (no DNS resolution). */
export function isPublicHttpUrl(raw: string): boolean {
  let u: URL;
  try {
    u = new URL(raw);
  } catch {
    return false;
  }
  if (u.protocol !== "http:" && u.protocol !== "https:") return false;
  const h = u.hostname.replace(/^\[|\]$/g, "");
  if (PRIVATE_HOST.test(h)) return false;
  if (/^\d+\.\d+\.\d+\.\d+$/.test(h)) {
    const [a, b] = h.split(".").map(Number) as [number, number];
    if (a === 10 || a === 127 || a === 0 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168)) return false;
  }
  if (h.includes(":")) {
    const l = h.toLowerCase();
    if (l === "::1" || l === "::" || l.startsWith("fc") || l.startsWith("fd") || l.startsWith("fe80")) return false;
  }
  return true;
}
