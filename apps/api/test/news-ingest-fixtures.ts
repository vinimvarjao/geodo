export const RSS = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:content="http://purl.org/rss/1.0/modules/content/" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:media="http://search.yahoo.com/mrss/">
<channel><title>Example News</title><link>https://example.com/</link><language>pt-BR</language>
<item><title>First &amp; foremost</title><link>https://example.com/a?utm_source=x&amp;id=1</link><guid isPermaLink="false">g-1</guid>
<pubDate>Sat, 12 Dec 2026 10:00:00 GMT</pubDate><dc:creator>Ana</dc:creator>
<description>&lt;p&gt;Summary &lt;b&gt;one&lt;/b&gt;&lt;/p&gt;</description><media:thumbnail url="https://example.com/i.jpg"/></item>
<item><title>Second</title><link>https://example.com/b</link><pubDate>Fri, 11 Dec 2026 10:00:00 GMT</pubDate><description>Plain</description></item>
<item><title>No link</title></item>
</channel></rss>`;

export const ATOM = `<?xml version="1.0"?>
<feed xmlns="http://www.w3.org/2005/Atom"><title>Atom Blog</title><link rel="alternate" href="https://blog.example/"/><id>x</id>
<entry><title>Entry</title><id>tag:1</id><link rel="alternate" href="/p/1?fbclid=zzz"/><published>2026-12-10T08:00:00Z</published>
<author><name>Bo</name></author><summary>Short</summary></entry></feed>`;

export const YT = `<?xml version="1.0"?>
<feed xmlns:yt="http://www.youtube.com/xml/schemas/2015" xmlns:media="http://search.yahoo.com/mrss/" xmlns="http://www.w3.org/2005/Atom">
<id>yt:channel:AAAAAAAAAAAAAAAAAAAAAA</id><yt:channelId>AAAAAAAAAAAAAAAAAAAAAA</yt:channelId><title>Chan</title>
<link rel="alternate" href="https://www.youtube.com/channel/UCAAAAAAAAAAAAAAAAAAAAAA"/>
<entry><id>yt:video:abcdefghijk</id><yt:videoId>abcdefghijk</yt:videoId><title>Vid</title>
<link rel="alternate" href="https://www.youtube.com/shorts/abcdefghijk"/><published>2026-12-12T00:00:00+00:00</published>
<media:group><media:title>Vid</media:title><media:thumbnail url="https://i.ytimg.com/vi/abcdefghijk/hq.jpg"/>
<media:description>About the video</media:description></media:group></entry></feed>`;
