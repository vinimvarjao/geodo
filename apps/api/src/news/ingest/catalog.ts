import type { NewsCatalogEntry, NewsTopic } from "@geodo/client";
import { youtubeFeedUrl } from "./youtube.js";

/**
 * Seed catalog. Every feed URL was fetched and parsed when this list was written.
 * `bias` is an editable estimate in [-1, +1] (left … right) with a one-line
 * rationale; null for non-political sources. These are rough, contestable
 * estimates, not facts — users can change them per source.
 */
export interface CatalogSeed extends Omit<NewsCatalogEntry, "added"> {
  feedUrl: string;
}

type Seed = Omit<CatalogSeed, "kind" | "paywall" | "feedUrl"> & { feedUrl: string; paywall?: boolean };

const rss = (s: Seed): CatalogSeed => ({ ...s, kind: "rss", paywall: s.paywall ?? false });
const yt = (s: Omit<Seed, "feedUrl" | "paywall"> & { channelId: string }): CatalogSeed => {
  const { channelId, ...rest } = s;
  return { ...rest, kind: "youtube", paywall: false, feedUrl: youtubeFeedUrl(channelId) };
};

const GEN: NewsTopic[] = ["politics", "economy", "world"];

export const CATALOG: CatalogSeed[] = [
  // Brazil — general news
  rss({ key: "folha", name: "Folha de S.Paulo", siteUrl: "https://www.folha.uol.com.br", lang: "pt", country: "BR", feedUrl: "https://feeds.folha.uol.com.br/emcimadahora/rss091.xml", bias: -0.1, biasNote: "Liberal centre-left editorial line; opinion columns span the spectrum.", topics: GEN, paywall: true }),
  rss({ key: "g1", name: "g1", siteUrl: "https://g1.globo.com", lang: "pt", country: "BR", feedUrl: "https://g1.globo.com/rss/g1/", bias: 0, biasNote: "Mainstream Globo portal; institutional centre, wire-style reporting.", topics: GEN }),
  rss({ key: "estadao", name: "Estadão", siteUrl: "https://www.estadao.com.br", lang: "pt", country: "BR", feedUrl: "https://www.estadao.com.br/arc/outboundfeeds/feeds/rss/sections/politica/", bias: 0.25, biasNote: "Liberal centre-right editorials, pro-market; news desk is conventional.", topics: ["politics", "economy"], paywall: true }),
  rss({ key: "bbc-brasil", name: "BBC News Brasil", siteUrl: "https://www.bbc.com/portuguese", lang: "pt", country: "BR", feedUrl: "https://feeds.bbci.co.uk/portuguese/rss.xml", bias: 0, biasNote: "Public broadcaster with an impartiality mandate.", topics: GEN }),
  rss({ key: "poder360", name: "Poder360", siteUrl: "https://www.poder360.com.br", lang: "pt", country: "BR", feedUrl: "https://www.poder360.com.br/feed/", bias: 0, biasNote: "Politics-focused, data-oriented; generally treated as centrist.", topics: ["politics", "economy"] }),
  rss({ key: "cnn-brasil", name: "CNN Brasil", siteUrl: "https://www.cnnbrasil.com.br", lang: "pt", country: "BR", feedUrl: "https://www.cnnbrasil.com.br/feed/", bias: 0.1, biasNote: "Mainstream TV portal; commentators lean slightly centre-right.", topics: GEN }),
  rss({ key: "metropoles", name: "Metrópoles", siteUrl: "https://www.metropoles.com", lang: "pt", country: "BR", feedUrl: "https://www.metropoles.com/feed", bias: 0.05, biasNote: "Brasília-based general portal; mostly centrist with political-gossip emphasis.", topics: ["politics", "culture", "sports"] }),
  rss({ key: "agencia-brasil", name: "Agência Brasil", siteUrl: "https://agenciabrasil.ebc.com.br", lang: "pt", country: "BR", feedUrl: "https://agenciabrasil.ebc.com.br/rss/ultimasnoticias/feed.xml", bias: 0, biasNote: "Public news agency (EBC); factual style, but government-funded so coverage can tilt toward the sitting government.", topics: GEN }),
  rss({ key: "dw-brasil", name: "DW Brasil", siteUrl: "https://www.dw.com/pt-br", lang: "pt", country: "DE", feedUrl: "https://rss.dw.com/xml/rss-br-all", bias: 0, biasNote: "German public international broadcaster; centrist, wire-style.", topics: ["world", "politics", "economy"] }),
  // Brazil — left / right voices
  rss({ key: "nexo", name: "Nexo Jornal", siteUrl: "https://www.nexojornal.com.br", lang: "pt", country: "BR", feedUrl: "https://www.nexojornal.com.br/rss.xml", bias: -0.2, biasNote: "Explanatory journalism; centre-left sensibility, data-driven.", topics: ["politics", "economy", "culture", "education"], paywall: true }),
  rss({ key: "piaui", name: "piauí", siteUrl: "https://piaui.folha.uol.com.br", lang: "pt", country: "BR", feedUrl: "https://piaui.folha.uol.com.br/feed/", bias: -0.35, biasNote: "Long-form magazine with a liberal-left editorial voice.", topics: ["politics", "culture", "opinion"], paywall: true }),
  rss({ key: "cartacapital", name: "CartaCapital", siteUrl: "https://www.cartacapital.com.br", lang: "pt", country: "BR", feedUrl: "https://www.cartacapital.com.br/feed/", bias: -0.6, biasNote: "Self-described left-leaning weekly, supportive of the labour/centre-left camp.", topics: ["politics", "economy", "opinion"] }),
  rss({ key: "brasil-247", name: "Brasil 247", siteUrl: "https://www.brasil247.com", lang: "pt", country: "BR", feedUrl: "https://www.brasil247.com/feed", bias: -0.8, biasNote: "Openly partisan left-wing outlet.", topics: ["politics", "opinion"] }),
  rss({ key: "intercept-brasil", name: "The Intercept Brasil", siteUrl: "https://www.intercept.com.br", lang: "pt", country: "BR", feedUrl: "https://www.intercept.com.br/feed/", bias: -0.65, biasNote: "Investigative outlet with an explicitly left/progressive perspective.", topics: ["politics", "opinion"] }),
  rss({ key: "agencia-publica", name: "Agência Pública", siteUrl: "https://apublica.org", lang: "pt", country: "BR", feedUrl: "https://apublica.org/feed/", bias: -0.55, biasNote: "Non-profit investigative journalism with a human-rights/left-leaning focus.", topics: ["politics", "environment", "opinion"] }),
  rss({ key: "veja", name: "Veja", siteUrl: "https://veja.abril.com.br", lang: "pt", country: "BR", feedUrl: "https://veja.abril.com.br/feed/", bias: 0.4, biasNote: "Weekly magazine with a centre-right, anti-statist editorial line.", topics: GEN }),
  rss({ key: "gazeta-do-povo", name: "Gazeta do Povo", siteUrl: "https://www.gazetadopovo.com.br", lang: "pt", country: "BR", feedUrl: "https://www.gazetadopovo.com.br/feed/rss/republica.xml", bias: 0.55, biasNote: "Conservative/liberal-right editorial line (politics section feed).", topics: ["politics", "economy"] }),
  rss({ key: "revista-oeste", name: "Revista Oeste", siteUrl: "https://revistaoeste.com", lang: "pt", country: "BR", feedUrl: "https://revistaoeste.com/feed/", bias: 0.75, biasNote: "Openly right-wing/conservative weekly.", topics: ["politics", "opinion"] }),
  // Brazil — business, science, tech
  rss({ key: "exame", name: "Exame", siteUrl: "https://exame.com", lang: "pt", country: "BR", feedUrl: "https://exame.com/feed/", bias: 0.2, biasNote: "Business press with a pro-market editorial stance.", topics: ["business", "economy", "technology"] }),
  rss({ key: "infomoney", name: "InfoMoney", siteUrl: "https://www.infomoney.com.br", lang: "pt", country: "BR", feedUrl: "https://www.infomoney.com.br/feed/", bias: 0.2, biasNote: "Markets and personal-finance portal; pro-market framing.", topics: ["business", "economy"] }),
  rss({ key: "jornal-da-usp", name: "Jornal da USP", siteUrl: "https://jornal.usp.br", lang: "pt", country: "BR", feedUrl: "https://jornal.usp.br/feed/", bias: null, biasNote: "University science and research news; not political.", topics: ["science", "education", "health"] }),
  rss({ key: "pesquisa-fapesp", name: "Revista Pesquisa FAPESP", siteUrl: "https://revistapesquisa.fapesp.br", lang: "pt", country: "BR", feedUrl: "https://revistapesquisa.fapesp.br/feed/", bias: null, biasNote: "Research-funding agency magazine; science coverage, not political.", topics: ["science", "technology", "education"] }),
  rss({ key: "tecmundo", name: "TecMundo", siteUrl: "https://www.tecmundo.com.br", lang: "pt", country: "BR", feedUrl: "https://rss.tecmundo.com.br/feed", bias: null, biasNote: "Consumer technology news; not political.", topics: ["technology", "culture"] }),
  rss({ key: "olhar-digital", name: "Olhar Digital", siteUrl: "https://olhardigital.com.br", lang: "pt", country: "BR", feedUrl: "https://olhardigital.com.br/feed/", bias: null, biasNote: "Consumer technology and science news; not political.", topics: ["technology", "science"] }),
  // International
  rss({ key: "bbc-world", name: "BBC News – World", siteUrl: "https://www.bbc.com/news", lang: "en", country: "GB", feedUrl: "https://feeds.bbci.co.uk/news/world/rss.xml", bias: -0.05, biasNote: "Public broadcaster with an impartiality mandate; mild centre tilt in most ratings.", topics: ["world", "politics"] }),
  rss({ key: "guardian-world", name: "The Guardian – World", siteUrl: "https://www.theguardian.com/world", lang: "en", country: "GB", feedUrl: "https://www.theguardian.com/world/rss", bias: -0.4, biasNote: "Centre-left editorial line; free to read.", topics: ["world", "politics", "environment"] }),
  rss({ key: "nyt-world", name: "The New York Times – World", siteUrl: "https://www.nytimes.com/section/world", lang: "en", country: "US", feedUrl: "https://rss.nytimes.com/services/xml/rss/nyt/World.xml", bias: -0.25, biasNote: "Mainstream US paper of record; centre-left lean in most ratings.", topics: ["world", "politics"], paywall: true }),
  rss({ key: "npr", name: "NPR News", siteUrl: "https://www.npr.org", lang: "en", country: "US", feedUrl: "https://feeds.npr.org/1001/rss.xml", bias: -0.2, biasNote: "US public radio; mild centre-left lean in most ratings.", topics: ["world", "politics", "culture"] }),
  rss({ key: "dw-english", name: "Deutsche Welle", siteUrl: "https://www.dw.com/en", lang: "en", country: "DE", feedUrl: "https://rss.dw.com/xml/rss-en-all", bias: 0, biasNote: "German public international broadcaster; centrist, wire-style.", topics: ["world", "politics", "economy"] }),
  rss({ key: "al-jazeera", name: "Al Jazeera English", siteUrl: "https://www.aljazeera.com", lang: "en", country: "QA", feedUrl: "https://www.aljazeera.com/xml/rss/all.xml", bias: -0.15, biasNote: "Qatar-funded; strong Global South and Middle East focus, critical of Western policy.", topics: ["world", "politics"] }),
  rss({ key: "economist", name: "The Economist – The world this week", siteUrl: "https://www.economist.com", lang: "en", country: "GB", feedUrl: "https://www.economist.com/the-world-this-week/rss.xml", bias: 0.15, biasNote: "Classical-liberal, pro-market editorial line.", topics: ["world", "economy", "politics"], paywall: true }),
  rss({ key: "reason", name: "Reason", siteUrl: "https://reason.com", lang: "en", country: "US", feedUrl: "https://reason.com/feed/", bias: 0.5, biasNote: "Libertarian magazine; right on economics, liberal on civil liberties.", topics: ["politics", "economy", "opinion"] }),
  rss({ key: "national-review", name: "National Review", siteUrl: "https://www.nationalreview.com", lang: "en", country: "US", feedUrl: "https://www.nationalreview.com/feed/", bias: 0.7, biasNote: "Established US conservative magazine.", topics: ["politics", "opinion"] }),
  rss({ key: "fox-news", name: "Fox News", siteUrl: "https://www.foxnews.com", lang: "en", country: "US", feedUrl: "https://moxie.foxnews.com/google-publisher/latest.xml", bias: 0.7, biasNote: "US cable news with a conservative-leaning opinion programme.", topics: ["politics", "world"] }),
  rss({ key: "jacobin", name: "Jacobin", siteUrl: "https://jacobin.com", lang: "en", country: "US", feedUrl: "https://jacobin.com/feed", bias: -0.8, biasNote: "Openly socialist magazine.", topics: ["politics", "economy", "opinion"] }),
  rss({ key: "nature", name: "Nature – News", siteUrl: "https://www.nature.com/news", lang: "en", country: "GB", feedUrl: "https://www.nature.com/nature.rss", bias: null, biasNote: "Scientific journal; not political.", topics: ["science", "health", "environment"] }),
  rss({ key: "scientific-american", name: "Scientific American", siteUrl: "https://www.scientificamerican.com", lang: "en", country: "US", feedUrl: "https://www.scientificamerican.com/platform/syndication/rss/", bias: null, biasNote: "Science magazine; not treated as political here.", topics: ["science", "technology", "health"] }),
  rss({ key: "quanta", name: "Quanta Magazine", siteUrl: "https://www.quantamagazine.org", lang: "en", country: "US", feedUrl: "https://api.quantamagazine.org/feed/", bias: null, biasNote: "Mathematics and science explainers; not political.", topics: ["science"] }),
  rss({ key: "ars-technica", name: "Ars Technica", siteUrl: "https://arstechnica.com", lang: "en", country: "US", feedUrl: "https://feeds.arstechnica.com/arstechnica/index", bias: null, biasNote: "Technology and science news; not treated as political here.", topics: ["technology", "science"] }),
  // YouTube channels
  yt({ key: "yt-manual-do-mundo", name: "Manual do Mundo", siteUrl: "https://www.youtube.com/@manualdomundo", lang: "pt", country: "BR", channelId: "UCKHhA5hN2UohhFDfNXB_cvQ", bias: null, biasNote: "Science and DIY experiments; not political.", topics: ["science", "education"] }),
  yt({ key: "yt-nerdologia", name: "Nerdologia", siteUrl: "https://www.youtube.com/@Nerdologia", lang: "pt", country: "BR", channelId: "UClu474HMt895mVxZdlIHXEA", bias: null, biasNote: "Science and culture explainers; not political.", topics: ["science", "culture", "education"] }),
  yt({ key: "yt-atila-iamarino", name: "Atila Iamarino", siteUrl: "https://www.youtube.com/@atilaiamarino", lang: "pt", country: "BR", channelId: "UCSTlOTcyUmzvhQi6F8lFi5w", bias: null, biasNote: "Science communication (biology, health); not political.", topics: ["science", "health"] }),
  yt({ key: "yt-cnn-brasil", name: "CNN Brasil", siteUrl: "https://www.youtube.com/@CNNBrasil", lang: "pt", country: "BR", channelId: "UCvdwhh_fDyWccR42-rReZLw", bias: 0.1, biasNote: "Same editorial profile as the CNN Brasil portal.", topics: GEN }),
  yt({ key: "yt-tv-cultura", name: "Jornalismo TV Cultura", siteUrl: "https://www.youtube.com/@jornalismotvcultura", lang: "pt", country: "BR", channelId: "UCXdXYG8dUmEv6jhEji_lSHg", bias: -0.05, biasNote: "Public broadcaster news programmes (state of São Paulo); generally centrist.", topics: GEN }),
  yt({ key: "yt-dw-news", name: "DW News", siteUrl: "https://www.youtube.com/@DWNews", lang: "en", country: "DE", channelId: "UCknLrEdhRCp1aegoMqRaCZg", bias: 0, biasNote: "Same editorial profile as Deutsche Welle.", topics: ["world", "politics"] }),
  yt({ key: "yt-kurzgesagt", name: "Kurzgesagt – In a Nutshell", siteUrl: "https://www.youtube.com/@kurzgesagt", lang: "en", country: "DE", channelId: "UCsXVk37bltHxD1rDPwtNM8Q", bias: null, biasNote: "Animated science explainers; not political.", topics: ["science", "education"] }),
  yt({ key: "yt-veritasium", name: "Veritasium", siteUrl: "https://www.youtube.com/@veritasium", lang: "en", country: "US", channelId: "UCHnyfMqiRRG1u-2MsSQLbXA", bias: null, biasNote: "Physics and science education; not political.", topics: ["science", "education"] }),
  yt({ key: "yt-3blue1brown", name: "3Blue1Brown", siteUrl: "https://www.youtube.com/@3blue1brown", lang: "en", country: "US", channelId: "UCYO_jab_esuFRV4b17AJtAw", bias: null, biasNote: "Visual mathematics; not political.", topics: ["science", "education"] }),
];

export const catalogByKey = (key: string): CatalogSeed | undefined => CATALOG.find((c) => c.key === key);
