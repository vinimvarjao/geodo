import { NEWS_TOPICS } from "@geodo/client";
import { describe, expect, it } from "vitest";
import { CATALOG } from "../src/news/ingest/catalog.js";
import { discoverFeeds, parseFeedXml } from "../src/news/ingest/feed.js";
import { decodeBody, KeyedGate } from "../src/news/ingest/http.js";
import { isAllowedBy, parseRobots } from "../src/news/ingest/robots.js";
import { sanitizeHtml } from "../src/news/ingest/sanitize.js";
import { extractArticle, judgeExtraction } from "../src/news/ingest/extract.js";
import { canonicalizeUrl, isPublicHttpUrl } from "../src/news/ingest/url.js";
import { jittered, scheduleFromEnv } from "../src/news/ingest/ingest.js";
import { extractChannelId, parseYoutubeInput } from "../src/news/ingest/youtube.js";

import { ATOM, RSS, YT } from "./news-ingest-fixtures.js";

const NOW = new Date("2026-12-13T00:00:00Z");

describe("feed parsing", () => {
  it("parses RSS 2.0", () => {
    const f = parseFeedXml(RSS, NOW);
    expect(f).toMatchObject({ title: "Example News", lang: "pt", isYoutube: false });
    expect(f.items).toHaveLength(2);
    expect(f.items[0]).toMatchObject({
      title: "First & foremost",
      url: "https://example.com/a?id=1",
      guid: "g-1",
      author: "Ana",
      summary: "Summary one",
      imageUrl: "https://example.com/i.jpg",
    });
    expect(f.items[0]?.publishedAt.toISOString()).toBe("2026-12-12T10:00:00.000Z");
  });

  it("parses Atom and resolves relative links", () => {
    const f = parseFeedXml(ATOM, NOW);
    expect(f.items[0]).toMatchObject({ url: "https://blog.example/p/1", author: "Bo", title: "Entry" });
  });

  it("parses YouTube feeds into videos", () => {
    const f = parseFeedXml(YT, NOW);
    expect(f.isYoutube).toBe(true);
    expect(f.items[0]).toMatchObject({
      videoId: "abcdefghijk",
      url: "https://www.youtube.com/watch?v=abcdefghijk",
      summary: "About the video",
      imageUrl: "https://i.ytimg.com/vi/abcdefghijk/hq.jpg",
      contentHtml: null,
    });
  });

  it("rejects non-feeds and decodes ISO-8859-1", () => {
    expect(() => parseFeedXml("<html></html>")).toThrow();
    expect(decodeBody(new Uint8Array([0x6a, 0x6f, 0xe3, 0x6f]), "text/xml; charset=ISO-8859-1")).toBe("joão");
  });

  it("autodiscovers feeds from HTML", () => {
    const html = `<html><head><link rel="alternate" type="application/rss+xml" href="/feed.xml"><link rel="alternate" type="text/html" href="/x"></head></html>`;
    expect(discoverFeeds(html, "https://site.example/home")).toEqual(["https://site.example/feed.xml"]);
  });
});

describe("youtube input", () => {
  const id = "UCAAAAAAAAAAAAAAAAAAAAAA";
  it("recognizes channel ids and URLs", () => {
    expect(parseYoutubeInput(id)).toEqual({ channelId: id });
    expect(parseYoutubeInput(`https://www.youtube.com/channel/${id}`)).toEqual({ channelId: id });
    expect(parseYoutubeInput(`https://www.youtube.com/feeds/videos.xml?channel_id=${id}`)).toEqual({ channelId: id });
    expect(parseYoutubeInput("@handle")).toEqual({ page: "https://www.youtube.com/@handle" });
    expect(parseYoutubeInput("https://m.youtube.com/@handle/videos")).toEqual({ page: "https://www.youtube.com/@handle" });
    expect(parseYoutubeInput("youtube.com/c/Name")).toEqual({ page: "https://www.youtube.com/c/Name" });
    expect(parseYoutubeInput("https://example.com/@handle")).toBeNull();
  });
  it("extracts the channel id from a channel page", () => {
    expect(extractChannelId(`<link rel="canonical" href="https://www.youtube.com/channel/${id}">`)).toBe(id);
    expect(extractChannelId(`x"externalId":"${id}"y`)).toBe(id);
    expect(extractChannelId("<html></html>")).toBeNull();
  });
});

describe("url canonicalization", () => {
  it("strips tracking, fragments and amp variants", () => {
    expect(canonicalizeUrl("https://Ex.com/a/?utm_source=x&utm_medium=y&fbclid=1&gclid=2&id=7#top")).toBe("https://ex.com/a/?id=7");
    expect(canonicalizeUrl("https://ex.com/story/amp/")).toBe("https://ex.com/story");
    expect(canonicalizeUrl("https://ex.com/s?amp=1")).toBe("https://ex.com/s");
    expect(canonicalizeUrl("https://amp.ex.com/s")).toBe("https://ex.com/s");
    expect(canonicalizeUrl("https://redir.ex.com/r/*https://real.ex.com/a?utm_x=1")).toBe("https://real.ex.com/a");
    expect(canonicalizeUrl("/rel", "https://ex.com/base")).toBe("https://ex.com/rel");
    expect(canonicalizeUrl("javascript:alert(1)")).toBeNull();
  });
  it("blocks private hosts", () => {
    for (const u of ["http://localhost/x", "http://127.0.0.1/", "http://10.0.0.1/", "http://192.168.1.1/", "http://[::1]/", "file:///etc/passwd"]) {
      expect(isPublicHttpUrl(u)).toBe(false);
    }
    expect(isPublicHttpUrl("https://example.com/feed")).toBe(true);
  });
});

describe("sanitizer", () => {
  it("strips scripts, handlers, iframes and styles", () => {
    const out = sanitizeHtml(
      `<div onclick="x()"><script>alert(1)</script><style>p{}</style><iframe src="https://evil"></iframe><p style="c:red" onmouseover="y()">Hi <a href="javascript:alert(1)">bad</a></p></div>`,
      "https://e.com/",
    );
    expect(out).toBe("<p>Hi bad</p>");
  });
  it("keeps allowed markup, absolutizes links and adds rel", () => {
    const out = sanitizeHtml(
      `<h1>T</h1><p>a <strong>b</strong> <em>c</em> <a href="/x" target="_blank" onclick="z">l</a></p><ul><li>1</li></ul><figure><img src="i.png" alt="A" onerror="q"><figcaption>Cap</figcaption></figure><pre><code>x &lt; y</code></pre><table><tr><td>1</td></tr></table>`,
      "https://e.com/dir/page",
    );
    expect(out).toContain("<h2>T</h2>");
    expect(out).toContain('<a href="https://e.com/x" rel="noopener noreferrer nofollow">l</a>');
    expect(out).toContain('<img src="https://e.com/dir/i.png" alt="A" loading="lazy">');
    expect(out).toContain("<figcaption>Cap</figcaption>");
    expect(out).toContain("<code>x &lt; y</code>");
    expect(out).toContain("<table><tr><td>1</td></tr></table>");
    expect(out).not.toMatch(/onclick|onerror|target=/);
  });
  it("drops data: and javascript: images", () => {
    expect(sanitizeHtml(`<img src="data:text/html;base64,AAA"><img src="javascript:1">`, "https://e.com")).toBe("");
  });
});

describe("extraction", () => {
  const para = "This is a reasonably long sentence about the news of the day that readers care about. ".repeat(4);
  const page = `<html><head><title>T</title><meta property="og:image" content="/cover.jpg"></head><body><nav>menu</nav>
    <article><h1>Headline</h1><p>${para}</p><p>${para}</p><p>${para} <a href="/more">more</a></p><script>evil()</script></article></body></html>`;
  it("extracts and sanitizes the article body with linkedom + Readability", () => {
    const r = extractArticle(page, "https://news.example/a");
    expect(r).not.toBeNull();
    expect(r?.wordCount).toBeGreaterThan(100);
    expect(r?.contentHtml).not.toContain("<script");
    expect(r?.contentHtml).toContain("https://news.example/more");
    expect(r?.imageUrl).toBe("https://news.example/cover.jpg");
  });
  it("flags short extracts as paywalled when the feed summary is longer", () => {
    const short = { contentHtml: "<p>x</p>", contentText: "x", wordCount: 40, imageUrl: null };
    expect(judgeExtraction(short, "word ".repeat(60)).status).toBe("skipped");
    expect(judgeExtraction({ ...short, wordCount: 10 }, "s").status).toBe("failed");
    expect(judgeExtraction({ ...short, wordCount: 300 }, "s").status).toBe("ok");
    expect(judgeExtraction(null, null).status).toBe("failed");
  });
});

describe("robots.txt", () => {
  const rules = parseRobots(`User-agent: *\nDisallow: /private\nAllow: /private/ok\n\nUser-agent: GeodoBot\nDisallow: /blocked$\n`);
  it("prefers the specific agent group and honors longest match", () => {
    expect(isAllowedBy(rules, "/blocked")).toBe(false);
    expect(isAllowedBy(rules, "/blocked/x")).toBe(true);
    expect(isAllowedBy(rules, "/private")).toBe(true);
    const star = parseRobots(`User-agent: *\nDisallow: /private\nAllow: /private/ok`);
    expect(isAllowedBy(star, "/private/x")).toBe(false);
    expect(isAllowedBy(star, "/private/ok")).toBe(true);
  });
});

describe("scheduling and gating", () => {
  it("reads NEWS_FETCH_MINUTES with jitter", () => {
    expect(scheduleFromEnv({}).intervalMs).toBe(60 * 60_000);
    expect(scheduleFromEnv({ NEWS_FETCH_MINUTES: "15" })).toEqual({ intervalMs: 15 * 60_000, firstDelayMs: 120_000 });
    expect(jittered(1000, () => 0)).toBe(900);
    expect(jittered(1000, () => 1)).toBe(1100);
  });
  it("runs one task per key at a time", async () => {
    const gate = new KeyedGate();
    let active = 0;
    let max = 0;
    const task = async () => {
      active++;
      max = Math.max(max, active);
      await new Promise((r) => setTimeout(r, 5));
      active--;
    };
    await Promise.all([gate.run("a", task), gate.run("a", task), gate.run("a", task)]);
    expect(max).toBe(1);
  });
});

describe("catalog", () => {
  it("is well formed", () => {
    const keys = new Set<string>();
    const feeds = new Set<string>();
    for (const e of CATALOG) {
      expect(keys.has(e.key)).toBe(false);
      expect(feeds.has(e.feedUrl)).toBe(false);
      keys.add(e.key);
      feeds.add(e.feedUrl);
      expect(e.feedUrl).toMatch(/^https:\/\//);
      expect(e.biasNote.length).toBeGreaterThan(5);
      if (e.bias !== null) expect(Math.abs(e.bias)).toBeLessThanOrEqual(1);
      expect(e.topics.length).toBeGreaterThan(0);
      for (const t of e.topics) expect(NEWS_TOPICS).toContain(t);
    }
    expect(CATALOG.length).toBeGreaterThanOrEqual(25);
    expect(CATALOG.some((e) => e.kind === "youtube")).toBe(true);
  });
});
