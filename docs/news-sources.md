# News sources

Geodo's news feed is built from sources you choose. Your own server fetches them (RSS, Atom, RDF, JSON Feed, and YouTube channel feeds), extracts readable text, and keeps a rolling window of items. Nothing is fetched from your device.

## How sources work

- **Add a source** from the catalog (`POST /news/sources` with `catalogKey`) or by `url`:
  - a feed URL (RSS 2.0, Atom, RDF or JSON Feed);
  - a site URL, in which case `<link rel="alternate">` autodiscovery finds the feed;
  - a YouTube channel URL (`/channel/UC…`, `/@handle`, `/c/…`, `/user/…`), a bare `@handle`, or a `UC…` channel id, which become `https://www.youtube.com/feeds/videos.xml?channel_id=…`.
  The feed is fetched once to validate it; name, language and kind come from the feed unless you provide them.
- **Schedule:** the first run happens 2 minutes after boot, then every `NEWS_FETCH_MINUTES` (default `60`) with about ±10% jitter. Disabled sources are skipped. Set `NEWS_WORKERS=off` to disable all background workers.
- **Fetching:** conditional GET (`ETag` / `Last-Modified`), 15 s timeout, 2 MB cap per feed, user agent `GeodoBot/1.0 (+https://github.com/vinimvarjao/geodo)`, one request at a time per host and three sources in parallel. Failures are stored in the source's `lastError` and retried on the next run.
- **Deduplication:** URLs are canonicalized (tracking parameters such as `utm_*`, `fbclid`, `gclid` removed, AMP variants and redirector wrappers unwrapped) and items are unique by canonical URL and by feed `guid`.
- **Retention:** items older than 30 days are deleted, except items you saved or that you interacted with in the last 90 days. Items older than 30 days are not imported at all.
- **Article extraction:** after each run up to 20 pending articles are processed one by one: the page is fetched (robots.txt respected, 15 s, 3 MB), the body is extracted with Mozilla Readability on linkedom, and the result is rebuilt through an allowlist sanitizer (basic text, headings h2–h4, lists, quotes, links with `rel="noopener noreferrer nofollow"`, images, code, simple tables; scripts, iframes, styles and event handlers never survive). If the feed already carries the full text it is used instead of fetching the page.
- **Paywalls:** sources flagged `paywall` (or pages whose extracted text is much shorter than the feed summary) keep only title, summary and link (`extractStatus = skipped`). Geodo does not try to bypass paywalls.
- **YouTube:** items are videos with id, title, description as summary and thumbnail. Duration is only stored when the feed provides it (YouTube's channel feed currently does not). Transcripts are not fetched: the common techniques are unreliable from datacenter IP addresses, so videos have `hasContent = false`.

## Bias estimates

Each source can carry a `bias` between -1 (left) and +1 (right) plus a one-line `biasNote`, or `null` for non-political sources. They feed the "other lens" and reading-diet features. They are rough, contestable estimates written by the project, not facts. Edit them to match your own judgement:

```
PATCH /news/sources/:id   { "bias": -0.2, "biasNote": "my reason" }
```

To change the defaults for everyone, edit `apps/api/src/news/ingest/catalog.ts`.

## Catalog

Every feed below was fetched and parsed successfully when the catalog was written (December 2026). Feeds change over time; a broken feed shows up as `lastError` on the source.

### Brazil and international news

| Key | Name | Country | Bias | Paywall | Note |
|---|---|---|---|---|---|
| `folha` | Folha de S.Paulo | BR | -0.1 | yes | Liberal centre-left editorial line; opinion columns span the spectrum. |
| `g1` | g1 | BR | 0 | no | Mainstream Globo portal; institutional centre, wire-style reporting. |
| `estadao` | Estadão | BR | 0.25 | yes | Liberal centre-right editorials, pro-market; news desk is conventional. |
| `bbc-brasil` | BBC News Brasil | BR | 0 | no | Public broadcaster with an impartiality mandate. |
| `poder360` | Poder360 | BR | 0 | no | Politics-focused, data-oriented; generally treated as centrist. |
| `cnn-brasil` | CNN Brasil | BR | 0.1 | no | Mainstream TV portal; commentators lean slightly centre-right. |
| `metropoles` | Metrópoles | BR | 0.05 | no | Brasília-based general portal; mostly centrist with political-gossip emphasis. |
| `agencia-brasil` | Agência Brasil | BR | 0 | no | Public news agency (EBC); factual style, but government-funded so coverage can tilt toward the sitting government. |
| `dw-brasil` | DW Brasil | DE | 0 | no | German public international broadcaster; centrist, wire-style. |
| `nexo` | Nexo Jornal | BR | -0.2 | yes | Explanatory journalism; centre-left sensibility, data-driven. |
| `piaui` | piauí | BR | -0.35 | yes | Long-form magazine with a liberal-left editorial voice. |
| `cartacapital` | CartaCapital | BR | -0.6 | no | Self-described left-leaning weekly, supportive of the labour/centre-left camp. |
| `brasil-247` | Brasil 247 | BR | -0.8 | no | Openly partisan left-wing outlet. |
| `intercept-brasil` | The Intercept Brasil | BR | -0.65 | no | Investigative outlet with an explicitly left/progressive perspective. |
| `agencia-publica` | Agência Pública | BR | -0.55 | no | Non-profit investigative journalism with a human-rights/left-leaning focus. |
| `veja` | Veja | BR | 0.4 | no | Weekly magazine with a centre-right, anti-statist editorial line. |
| `gazeta-do-povo` | Gazeta do Povo | BR | 0.55 | no | Conservative/liberal-right editorial line (politics section feed). |
| `revista-oeste` | Revista Oeste | BR | 0.75 | no | Openly right-wing/conservative weekly. |
| `exame` | Exame | BR | 0.2 | no | Business press with a pro-market editorial stance. |
| `infomoney` | InfoMoney | BR | 0.2 | no | Markets and personal-finance portal; pro-market framing. |
| `jornal-da-usp` | Jornal da USP | BR | – | no | University science and research news; not political. |
| `pesquisa-fapesp` | Revista Pesquisa FAPESP | BR | – | no | Research-funding agency magazine; science coverage, not political. |
| `tecmundo` | TecMundo | BR | – | no | Consumer technology news; not political. |
| `olhar-digital` | Olhar Digital | BR | – | no | Consumer technology and science news; not political. |
| `bbc-world` | BBC News – World | GB | -0.05 | no | Public broadcaster with an impartiality mandate; mild centre tilt in most ratings. |
| `guardian-world` | The Guardian – World | GB | -0.4 | no | Centre-left editorial line; free to read. |
| `nyt-world` | The New York Times – World | US | -0.25 | yes | Mainstream US paper of record; centre-left lean in most ratings. |
| `npr` | NPR News | US | -0.2 | no | US public radio; mild centre-left lean in most ratings. |
| `dw-english` | Deutsche Welle | DE | 0 | no | German public international broadcaster; centrist, wire-style. |
| `al-jazeera` | Al Jazeera English | QA | -0.15 | no | Qatar-funded; strong Global South and Middle East focus, critical of Western policy. |
| `economist` | The Economist – The world this week | GB | 0.15 | yes | Classical-liberal, pro-market editorial line. |
| `reason` | Reason | US | 0.5 | no | Libertarian magazine; right on economics, liberal on civil liberties. |
| `national-review` | National Review | US | 0.7 | no | Established US conservative magazine. |
| `fox-news` | Fox News | US | 0.7 | no | US cable news with a conservative-leaning opinion programme. |
| `jacobin` | Jacobin | US | -0.8 | no | Openly socialist magazine. |
| `nature` | Nature – News | GB | – | no | Scientific journal; not political. |
| `scientific-american` | Scientific American | US | – | no | Science magazine; not treated as political here. |
| `quanta` | Quanta Magazine | US | – | no | Mathematics and science explainers; not political. |
| `ars-technica` | Ars Technica | US | – | no | Technology and science news; not treated as political here. |

### YouTube channels

| Key | Name | Country | Bias | Paywall | Note |
|---|---|---|---|---|---|
| `yt-manual-do-mundo` | Manual do Mundo | BR | – | no | Science and DIY experiments; not political. |
| `yt-nerdologia` | Nerdologia | BR | – | no | Science and culture explainers; not political. |
| `yt-atila-iamarino` | Atila Iamarino | BR | – | no | Science communication (biology, health); not political. |
| `yt-cnn-brasil` | CNN Brasil | BR | 0.1 | no | Same editorial profile as the CNN Brasil portal. |
| `yt-tv-cultura` | Jornalismo TV Cultura | BR | -0.05 | no | Public broadcaster news programmes (state of São Paulo); generally centrist. |
| `yt-dw-news` | DW News | DE | 0 | no | Same editorial profile as Deutsche Welle. |
| `yt-kurzgesagt` | Kurzgesagt – In a Nutshell | DE | – | no | Animated science explainers; not political. |
| `yt-veritasium` | Veritasium | US | – | no | Physics and science education; not political. |
| `yt-3blue1brown` | 3Blue1Brown | US | – | no | Visual mathematics; not political. |

### Not included

- **UOL**: the public feed mixes partner sites, so it was left out.
- **Valor Econômico, O Globo, Brasil de Fato, Associated Press**: no working public feed was found at the usual URLs, or the server blocked automated access. Estadão and Gazeta do Povo are included through their working section feeds (politics) only. Needs RSSHub (optional service) if you want them.
- **Reuters**: no official feed. Needs RSSHub (optional service).

## RSSHub (optional)

For sites without a feed you can run [RSSHub](https://github.com/DIYgod/RSSHub) as a separate container and add its generated URL as a normal source (`POST /news/sources` with `url`). RSSHub is AGPL-3.0, so run it as its own service and talk to it over HTTP only. It is not part of the default compose file, to keep the server light.

## Privacy

- All fetching happens on your server. The sites you follow see your server's IP address and the `GeodoBot` user agent, never your device or account.
- Article text and reading signals stay in your own database. Article content is never written to logs.
