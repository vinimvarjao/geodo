import { fetchText } from "./http.js";

const CHANNEL_ID = /^UC[A-Za-z0-9_-]{22}$/;
export const youtubeFeedUrl = (channelId: string) => `https://www.youtube.com/feeds/videos.xml?channel_id=${channelId}`;

export type YoutubeRef = { channelId: string } | { page: string };

/** Pure parsing of the accepted forms; `page` means a channel page must be fetched to find the id. */
export function parseYoutubeInput(input: string): YoutubeRef | null {
  const raw = input.trim();
  if (CHANNEL_ID.test(raw)) return { channelId: raw };
  if (/^@[\w.-]{2,}$/.test(raw)) return { page: `https://www.youtube.com/${raw}` };
  let u: URL;
  try {
    u = new URL(/^[a-z]+:\/\//i.test(raw) ? raw : `https://${raw}`);
  } catch {
    return null;
  }
  const host = u.hostname.replace(/^(www|m)\./, "");
  if (host !== "youtube.com") return null;
  if (u.pathname === "/feeds/videos.xml") {
    const id = u.searchParams.get("channel_id");
    return id && CHANNEL_ID.test(id) ? { channelId: id } : null;
  }
  const parts = u.pathname.split("/").filter(Boolean);
  if (parts[0] === "channel" && parts[1] && CHANNEL_ID.test(parts[1])) return { channelId: parts[1] };
  if (parts[0]?.startsWith("@")) return { page: `https://www.youtube.com/${parts[0]}` };
  if ((parts[0] === "c" || parts[0] === "user") && parts[1]) return { page: `https://www.youtube.com/${parts[0]}/${parts[1]}` };
  return null;
}

export function extractChannelId(html: string): string | null {
  const patterns = [
    /<link[^>]+rel=["']canonical["'][^>]+href=["']https:\/\/www\.youtube\.com\/channel\/(UC[\w-]{22})/i,
    /channel_id=(UC[\w-]{22})/,
    /"(?:channelId|externalId|browseId)":"(UC[\w-]{22})"/,
  ];
  for (const re of patterns) {
    const m = re.exec(html);
    if (m?.[1]) return m[1];
  }
  return null;
}

/** Resolves a channel URL, @handle or UC… id to its Atom feed URL; null when the input is not a YouTube reference. */
export async function resolveYoutubeFeed(input: string): Promise<string | null> {
  const ref = parseYoutubeInput(input);
  if (!ref) return null;
  if ("channelId" in ref) return youtubeFeedUrl(ref.channelId);
  const res = await fetchText(ref.page, { maxBytes: 3 * 1024 * 1024, headers: { "Accept-Language": "en", Cookie: "CONSENT=YES+1" } });
  const id = res.ok ? extractChannelId(res.text) : null;
  if (!id) throw new Error("youtube_channel_not_found");
  return youtubeFeedUrl(id);
}
