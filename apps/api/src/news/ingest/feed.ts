import { parseFeed } from "feedsmith";
import { parseHTML } from "linkedom";
import { firstImage, htmlToText } from "./sanitize.js";
import { canonicalizeUrl } from "./url.js";

export interface ParsedItem {
  url: string;
  guid: string | null;
  title: string;
  summary: string | null;
  author: string | null;
  imageUrl: string | null;
  publishedAt: Date;
  /** Full HTML when the feed carries it (content:encoded / atom content). */
  contentHtml: string | null;
  videoId: string | null;
  durationSeconds: number | null;
}

export interface ParsedFeed {
  title: string | null;
  siteUrl: string | null;
  lang: string | null;
  isYoutube: boolean;
  items: ParsedItem[];
}

type Loose = any; // feedsmith's union of feed shapes (rss/atom/rdf/json) is normalized below.

const text = (v: Loose): string | null => {
  const s = typeof v === "string" ? v : typeof v?.value === "string" ? v.value : null;
  return s?.trim() ? s.trim() : null;
};

const SUMMARY_MAX = 600;

function toSummary(html: string | null): string | null {
  if (!html) return null;
  const t = htmlToText(html);
  if (!t) return null;
  return t.length > SUMMARY_MAX ? `${t.slice(0, SUMMARY_MAX - 1).trimEnd()}…` : t;
}

function parseDate(v: Loose, now: Date): Date {
  const raw = typeof v === "string" ? v : v instanceof Date ? v.toISOString() : null;
  const d = raw ? new Date(raw) : null;
  if (!d || Number.isNaN(d.getTime())) return now;
  return d.getTime() > now.getTime() ? now : d;
}

function firstLink(links: Loose[] | undefined, base: string | null): string | null {
  const list = links ?? [];
  const alt = list.find((l) => (!l.rel || l.rel === "alternate") && (!l.type || /html/.test(l.type))) ?? list[0];
  return alt?.href ? canonicalizeUrl(alt.href, base ?? undefined) : null;
}

function mediaImage(item: Loose): string | null {
  const groups: Loose[] = item.media?.groups ?? [];
  const thumbs: Loose[] = [...(item.media?.thumbnails ?? []), ...groups.flatMap((g) => g.thumbnails ?? [])];
  const contents: Loose[] = [...(item.media?.contents ?? []), ...groups.flatMap((g) => g.contents ?? [])];
  const t = thumbs.find((x) => x.url);
  if (t) return t.url;
  const c = contents.find((x) => x.url && (x.medium === "image" || /^image\//.test(x.type ?? "")));
  if (c) return c.url;
  const enc = (item.enclosures ?? []).find((e: Loose) => /^image\//.test(e.type ?? "") && e.url);
  return enc?.url ?? null;
}

const YT_ID = /(?:yt:video:|[?&/]v=|\/shorts\/|\/v\/|youtu\.be\/)([\w-]{11})/;

function youtubeInfo(item: Loose): { videoId: string | null; duration: number | null; description: string | null } {
  const id: string | null = item.yt?.videoId ?? (typeof item.id === "string" ? YT_ID.exec(item.id)?.[1] ?? null : null);
  const groups: Loose[] = item.media?.groups ?? [];
  const description = text(groups.find((g) => g.description)?.description) ?? text(item.media?.description);
  const dur = groups.flatMap((g) => g.contents ?? []).find((c) => typeof c.duration === "number")?.duration;
  return { videoId: id, duration: typeof dur === "number" ? Math.round(dur) : null, description };
}

export function parseFeedXml(xml: string, now = new Date()): ParsedFeed {
  const parsed: Loose = parseFeed(xml);
  const feed: Loose = parsed.feed;
  const format: string = parsed.format;
  const siteUrl =
    format === "atom"
      ? firstLink(feed.links, null)
      : format === "json"
        ? (feed.home_page_url ?? null)
        : (feed.link ?? null);
  const isYoutube = format === "atom" && Boolean(feed.yt?.channelId || /^yt:channel:/.test(feed.id ?? ""));
  const rawItems: Loose[] = (format === "atom" ? feed.entries : format === "json" ? feed.items : feed.items) ?? [];
  const items: ParsedItem[] = [];
  for (const it of rawItems) {
    let url: string | null;
    let title: string | null;
    let summaryHtml: string | null;
    let contentHtml: string | null = null;
    let author: string | null;
    let published: Loose;
    let guid: string | null;
    if (format === "atom") {
      url = firstLink(it.links, siteUrl);
      title = text(it.title);
      summaryHtml = text(it.summary);
      contentHtml = text(it.content);
      author = text(it.authors?.[0]?.name);
      published = it.published ?? it.updated;
      guid = typeof it.id === "string" ? it.id : null;
    } else if (format === "json") {
      url = it.url ? canonicalizeUrl(it.url, siteUrl ?? undefined) : null;
      title = text(it.title);
      summaryHtml = text(it.summary);
      contentHtml = text(it.content_html);
      author = text(it.authors?.[0]?.name);
      published = it.date_published;
      guid = typeof it.id === "string" ? it.id : null;
    } else {
      const rawLink = text(it.link) ?? (it.guid?.isPermaLink !== false && /^https?:/.test(text(it.guid) ?? "") ? text(it.guid) : null);
      url = rawLink ? canonicalizeUrl(rawLink, siteUrl ?? undefined) : null;
      title = text(it.title) ?? text(it.dc?.titles?.[0]);
      summaryHtml = text(it.description);
      contentHtml = text(it.content?.encoded);
      author = text(it.authors?.[0]) ?? text(it.dc?.creators?.[0]) ?? text(it.itunes?.author);
      published = it.pubDate ?? it.dc?.dates?.[0];
      guid = text(it.guid) ?? text(it.rdf?.about);
    }
    if (!url || !title) continue;
    const yt = isYoutube ? youtubeInfo(it) : { videoId: null, duration: null, description: null };
    const summary = isYoutube ? (yt.description ? toSummary(yt.description) : null) : toSummary(summaryHtml ?? contentHtml);
    const image = mediaImage(it) ?? firstImage(contentHtml ?? summaryHtml ?? "", url);
    items.push({
      url: yt.videoId ? `https://www.youtube.com/watch?v=${yt.videoId}` : url,
      guid,
      title: htmlToText(title).slice(0, 500),
      summary,
      author,
      imageUrl: image ? canonicalizeUrl(image, url) : null,
      publishedAt: parseDate(published, now),
      contentHtml: isYoutube ? null : contentHtml,
      videoId: yt.videoId,
      durationSeconds: yt.duration,
    });
  }
  const lang = format === "json" ? feed.language : feed.language;
  return {
    title: text(feed.title) ? htmlToText(text(feed.title) as string) : null,
    siteUrl: siteUrl ? canonicalizeUrl(siteUrl) : null,
    lang: typeof lang === "string" && lang ? lang.slice(0, 2).toLowerCase() : null,
    isYoutube,
    items,
  };
}

/** Feed URLs advertised by `<link rel="alternate" type="application/rss+xml|atom+xml">`. */
export function discoverFeeds(html: string, pageUrl: string): string[] {
  const { document } = parseHTML(html);
  const out: string[] = [];
  for (const el of Array.from(document.querySelectorAll("link[rel~='alternate']")) as { remove(): void; getAttribute(n: string): string | null }[]) {
    const type = (el.getAttribute("type") ?? "").toLowerCase();
    if (!/(rss|atom)\+xml|application\/(xml|feed\+json)|text\/xml/.test(type)) continue;
    const href = el.getAttribute("href");
    if (!href) continue;
    try {
      const abs = new URL(href, pageUrl).toString();
      if (!out.includes(abs)) out.push(abs);
    } catch {
      /* ignore */
    }
  }
  return out;
}

export function looksLikeFeed(text: string): boolean {
  return /<(rss|feed|rdf:RDF)[\s>]/i.test(text.slice(0, 4096)) || /^\s*\{\s*"version"\s*:\s*"https:\/\/jsonfeed/.test(text);
}
