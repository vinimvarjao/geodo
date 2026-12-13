import { fetchText } from "./http.js";

const TTL_MS = 24 * 3600_000;
const AGENT = "geodobot";

interface Rules {
  allow: string[];
  disallow: string[];
  at: number;
}

export function parseRobots(text: string): Pick<Rules, "allow" | "disallow"> {
  const groups: { agents: string[]; allow: string[]; disallow: string[] }[] = [];
  let cur: (typeof groups)[number] | null = null;
  let lastWasAgent = false;
  for (const lineRaw of text.split(/\r?\n/)) {
    const line = lineRaw.replace(/#.*/, "").trim();
    const idx = line.indexOf(":");
    if (idx < 0) continue;
    const key = line.slice(0, idx).trim().toLowerCase();
    const val = line.slice(idx + 1).trim();
    if (key === "user-agent") {
      if (!cur || !lastWasAgent) {
        cur = { agents: [], allow: [], disallow: [] };
        groups.push(cur);
      }
      cur.agents.push(val.toLowerCase());
      lastWasAgent = true;
      continue;
    }
    lastWasAgent = false;
    if (!cur) continue;
    if (key === "allow" && val) cur.allow.push(val);
    if (key === "disallow" && val) cur.disallow.push(val);
  }
  const specific = groups.filter((g) => g.agents.some((a) => a !== "*" && AGENT.includes(a)));
  const chosen = specific.length ? specific : groups.filter((g) => g.agents.includes("*"));
  return { allow: chosen.flatMap((g) => g.allow), disallow: chosen.flatMap((g) => g.disallow) };
}

function matches(rule: string, path: string): number {
  const anchored = rule.endsWith("$");
  const body = anchored ? rule.slice(0, -1) : rule;
  const re = new RegExp("^" + body.replace(/[.+?^${}()|[\]\\]/g, "\\$&").replace(/\*/g, ".*") + (anchored ? "$" : ""));
  return re.test(path) ? body.length : -1;
}

export function isAllowedBy(rules: Pick<Rules, "allow" | "disallow">, path: string): boolean {
  const a = Math.max(-1, ...rules.allow.map((r) => matches(r, path)));
  const d = Math.max(-1, ...rules.disallow.map((r) => matches(r, path)));
  return d < 0 || a >= d;
}

const cache = new Map<string, Rules>();

export function clearRobotsCache() {
  cache.clear();
}

/** Cached robots.txt check; unreachable or missing robots.txt means allowed. */
export async function robotsAllows(url: string): Promise<boolean> {
  let u: URL;
  try {
    u = new URL(url);
  } catch {
    return false;
  }
  let rules = cache.get(u.origin);
  if (!rules || Date.now() - rules.at > TTL_MS) {
    rules = { allow: [], disallow: [], at: Date.now() };
    try {
      const res = await fetchText(`${u.origin}/robots.txt`, { maxBytes: 512 * 1024, timeoutMs: 8000 });
      if (res.ok && res.status === 200) rules = { ...parseRobots(res.text), at: Date.now() };
    } catch {
      /* treat as no restrictions */
    }
    cache.set(u.origin, rules);
  }
  return isAllowedBy(rules, u.pathname + u.search);
}
