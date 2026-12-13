import type {
  BubbleReport,
  FeedEntry,
  FeedSlot,
  GeodoClient,
  NewsCatalogEntry,
  NewsItem,
  NewsItemFull,
  NewsPreferences,
  NewsSignal,
  NewsSource,
  NewsTopic,
  Result,
} from "@geodo/client";
import { NEWS_TOPICS } from "@geodo/client";

export type NewsApi = GeodoClient["news"];

const ok = <T>(value: T): Result<T> => ({ ok: true, value });
const fail = (status: number, code: string): Result<never> => ({ ok: false, error: { kind: "http", status, code } });

function art(hue: number, hue2: number): string {
  const svg = `<svg xmlns='http://www.w3.org/2000/svg' width='640' height='360'><defs><linearGradient id='g' x1='0' y1='0' x2='1' y2='1'><stop offset='0' stop-color='hsl(${hue} 45% 62%)'/><stop offset='1' stop-color='hsl(${hue2} 50% 38%)'/></linearGradient></defs><rect width='640' height='360' fill='url(#g)'/><circle cx='480' cy='110' r='70' fill='white' fill-opacity='.18'/></svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

interface Seed {
  id: string;
  name: string;
  kind: "rss" | "youtube";
  bias: number | null;
  note: string;
  topics: NewsTopic[];
  paywall?: boolean;
  catalog?: boolean;
  enabled?: boolean;
}

const SEEDS: Seed[] = [
  { id: "s-aurora", name: "Aurora Diária", kind: "rss", bias: -0.7, note: "Linha editorial progressista, foco em política social.", topics: ["politics", "economy"] },
  { id: "s-praca", name: "Praça Pública", kind: "rss", bias: -0.3, note: "Centro-esquerda, reportagens longas.", topics: ["world", "culture"] },
  { id: "s-meridiano", name: "Meridiano", kind: "rss", bias: 0, note: "Agência de notícias com cobertura factual.", topics: ["world", "economy", "science"] },
  { id: "s-ponte", name: "Ponte Liberal", kind: "rss", bias: 0.35, note: "Centro-direita, foco em economia e mercado.", topics: ["business", "economy"], paywall: true },
  { id: "s-farol", name: "Farol Nacional", kind: "rss", bias: 0.75, note: "Linha editorial conservadora.", topics: ["politics", "opinion"] },
  { id: "s-lab", name: "Laboratório Aberto", kind: "rss", bias: null, note: "Divulgação científica, sem recorte político.", topics: ["science", "technology", "health"] },
  { id: "s-canal-ciencia", name: "Canal Ciência Viva", kind: "youtube", bias: null, note: "Vídeos de ciência e tecnologia.", topics: ["science", "technology"] },
  { id: "s-canal-debate", name: "Debate em Pauta", kind: "youtube", bias: 0.1, note: "Entrevistas e debates.", topics: ["politics", "culture"] },
  { id: "c-verde", name: "Verde Brasil", kind: "rss", bias: -0.2, note: "Cobertura ambiental.", topics: ["environment"], catalog: true },
  { id: "c-bolsa", name: "Bolsa em Foco", kind: "rss", bias: 0.5, note: "Mercados e negócios.", topics: ["business"], catalog: true, paywall: true },
  { id: "c-educa", name: "Educa Mais", kind: "rss", bias: null, note: "Notícias de educação.", topics: ["education"], catalog: true },
  { id: "c-canal-historia", name: "Histórias do Mundo", kind: "youtube", bias: null, note: "Documentários curtos.", topics: ["world", "culture"], catalog: true },
];

const TITLES: [string, string, NewsTopic][] = [
  ["Cidades brasileiras testam tarifa zero no transporte coletivo", "Prefeituras avaliam o impacto do passe livre na mobilidade e no orçamento municipal após um ano de projeto-piloto.", "politics"],
  ["Inflação desacelera e juros entram no radar do próximo trimestre", "Analistas divergem sobre o ritmo de queda da taxa básica e os efeitos no crédito para famílias.", "economy"],
  ["Cúpula do clima termina com metas revisadas e cobranças a países ricos", "Delegações negociaram até a madrugada um texto final que amplia o fundo de adaptação.", "world"],
  ["Telescópio flagra galáxia formada poucos milhões de anos após o Big Bang", "A observação desafia modelos de formação estelar e abre perguntas sobre a matéria escura.", "science"],
  ["Modelos de linguagem pequenos ganham espaço em celulares", "Rodar IA no próprio aparelho reduz custo e melhora a privacidade, mas impõe limites de memória.", "technology"],
  ["Estudo liga sono regular a menor risco cardiovascular", "Pesquisadores acompanharam 90 mil adultos por oito anos e encontraram padrão consistente entre horários e saúde do coração.", "health"],
  ["Festival de literatura reúne autores de dez países em Paraty", "Programação inclui oficinas de tradução, saraus e mesas sobre leitura na era digital.", "culture"],
  ["Seleção feminina fecha preparação com goleada amistosa", "Técnica testou três formações diferentes e destacou a profundidade do elenco.", "sports"],
  ["Escolas apostam em leitura em voz alta para recuperar aprendizagem", "Redes públicas relatam avanço na fluência depois de seis meses de rodas de leitura diárias.", "education"],
  ["Mata Atlântica ganha corredor ecológico de 40 mil hectares", "Projeto conecta fragmentos de floresta e deve beneficiar espécies ameaçadas de extinção.", "environment"],
  ["Startups de energia solar levantam rodada recorde", "Capital privado volta ao setor com foco em armazenamento e redes inteligentes.", "business"],
  ["Por que ainda lemos livros longos", "Um ensaio sobre atenção, ócio e o prazer de ficar horas dentro da mesma história.", "opinion"],
];

const PARAS = [
  "O assunto vem ganhando espaço no debate público nas últimas semanas, com posições distintas entre especialistas, gestores e a população diretamente afetada.",
  "De acordo com os dados mais recentes, o cenário é de cautela: há avanços pontuais, mas ainda faltam informações para afirmar que a tendência vai se sustentar no longo prazo.",
  "Ouvidos pela reportagem, três pesquisadores destacaram que o contexto importa tanto quanto os números, e que comparações entre regiões exigem atenção às diferenças locais.",
  "Para quem acompanha o tema de perto, o próximo passo será observar como as decisões já anunciadas saem do papel e quais mecanismos de acompanhamento serão adotados.",
];

function contentFor(title: string, seed: number): string {
  const img = art(200 + seed * 17, 260 + seed * 11);
  return [
    `<p>${PARAS[0]}</p>`,
    `<h2>O que está em jogo</h2>`,
    `<p>${PARAS[1]}</p>`,
    `<figure><img src="${img}" alt="Ilustração abstrata em tons suaves" width="640" height="360"><figcaption>Imagem ilustrativa gerada para esta demonstração.</figcaption></figure>`,
    `<p>${PARAS[2]}</p>`,
    `<blockquote><p>“Não existe resposta única; existe a pergunta certa feita com paciência.”</p></blockquote>`,
    `<h2>E agora?</h2>`,
    `<p>${PARAS[3]}</p>`,
    `<ul><li>Acompanhar os indicadores trimestrais</li><li>Comparar fontes com linhas editoriais distintas</li><li>Voltar ao tema depois de algumas semanas</li></ul>`,
    `<p>${title}: o debate continua e deve render novos desdobramentos nos próximos dias, com <a href="https://example.com/mais">mais informações</a> a caminho.</p>`,
  ].join("");
}

export interface FakeNewsState {
  sources: NewsSource[];
  prefs: NewsPreferences;
  signals: NewsSignal[];
  dismissed: Set<string>;
  saved: Set<string>;
  calls: string[];
}

export interface FakeNewsOptions {
  now?: number;
  /** Items generated per kind. */
  articleCount?: number;
  videoCount?: number;
  latencyMs?: number;
}

export function createFakeNews(options: FakeNewsOptions = {}): { api: NewsApi; state: FakeNewsState } {
  const now = options.now ?? Date.now();
  const latency = options.latencyMs ?? 0;
  const wait = <T,>(v: T): Promise<T> => (latency > 0 ? new Promise((r) => setTimeout(() => r(v), latency)) : Promise.resolve(v));

  const toSource = (s: Seed, extra: Partial<NewsSource> = {}): NewsSource => ({
    id: s.id,
    kind: s.kind,
    name: s.name,
    feedUrl: `https://${s.id}.example/feed`,
    siteUrl: `https://${s.id}.example`,
    lang: "pt-BR",
    bias: s.bias,
    biasNote: s.note,
    topics: s.topics,
    paywall: s.paywall ?? false,
    enabled: s.enabled ?? true,
    catalogKey: s.catalog ? s.id : null,
    lastFetchedAt: new Date(now - 25 * 60_000).toISOString(),
    lastError: null,
    itemCount: 12,
    ...extra,
  });

  const state: FakeNewsState = {
    sources: SEEDS.filter((s) => !s.catalog).map((s) => toSource(s)),
    prefs: { topics: ["science", "technology"], variety: 0.35 },
    signals: [],
    dismissed: new Set(),
    saved: new Set(),
    calls: [],
  };
  state.sources[3] = { ...state.sources[3]!, lastError: "HTTP 503 ao buscar o feed", lastFetchedAt: new Date(now - 6 * 3_600_000).toISOString() };

  const articleCount = options.articleCount ?? 48;
  const videoCount = options.videoCount ?? 18;
  const rssSources = SEEDS.filter((s) => s.kind === "rss" && !s.catalog);
  const ytSources = SEEDS.filter((s) => s.kind === "youtube" && !s.catalog);

  const items: NewsItemFull[] = [];
  for (let i = 0; i < articleCount; i++) {
    const [title, summary, topic] = TITLES[i % TITLES.length]!;
    const src = rssSources[i % rssSources.length]!;
    const paywall = src.paywall === true && i % 2 === 0;
    items.push({
      id: `a-${i + 1}`,
      kind: "article",
      sourceId: src.id,
      sourceName: src.name,
      sourceBias: src.bias,
      url: `https://${src.id}.example/materia-${i + 1}`,
      title: i < TITLES.length ? title : `${title} (parte ${Math.floor(i / TITLES.length) + 1})`,
      summary,
      author: i % 3 === 0 ? "Redação" : null,
      imageUrl: i % 3 === 1 ? null : art(190 + i * 13, 250 + i * 7),
      lang: "pt-BR",
      publishedAt: new Date(now - (12 + i * 47) * 60_000).toISOString(),
      topic,
      hasContent: !paywall,
      wordCount: paywall ? null : 650 + i * 11,
      videoId: null,
      durationSeconds: null,
      saved: false,
      contentHtml: paywall ? null : contentFor(title, i),
      transcript: null,
      paywall,
    });
  }
  for (let i = 0; i < videoCount; i++) {
    const [title, summary, topic] = TITLES[(i + 3) % TITLES.length]!;
    const src = ytSources[i % ytSources.length]!;
    items.push({
      id: `v-${i + 1}`,
      kind: "video",
      sourceId: src.id,
      sourceName: src.name,
      sourceBias: src.bias,
      url: `https://www.youtube.com/watch?v=M7lc1UVf-VE`,
      title,
      summary,
      author: null,
      imageUrl: art(30 + i * 19, 90 + i * 9),
      lang: "pt-BR",
      publishedAt: new Date(now - (90 + i * 130) * 60_000).toISOString(),
      topic,
      hasContent: false,
      wordCount: null,
      videoId: "M7lc1UVf-VE",
      durationSeconds: 240 + i * 97,
      saved: false,
      contentHtml: null,
      transcript: null,
      paywall: false,
    });
  }

  const brief = (it: NewsItemFull): NewsItem => {
    const { contentHtml: _c, transcript: _t, paywall: _p, ...rest } = it;
    void _c;
    void _t;
    void _p;
    return { ...rest, saved: state.saved.has(it.id) };
  };

  const slotAt = (i: number): FeedSlot => (i % 20 === 19 ? "wildcard" : i % 7 === 4 ? "serendipity" : i % 6 === 5 ? "other_lens" : "affinity");

  const catalog = (): NewsCatalogEntry[] =>
    SEEDS.map((s) => ({
      key: s.id,
      kind: s.kind,
      name: s.name,
      siteUrl: `https://${s.id}.example`,
      lang: "pt-BR",
      country: "BR",
      bias: s.bias,
      biasNote: s.note,
      topics: s.topics,
      paywall: s.paywall ?? false,
      added: state.sources.some((x) => x.catalogKey === s.id || x.id === s.id),
    }));

  const api: NewsApi = {
    feed: async (params = {}) => {
      state.calls.push(`feed:${params.kind ?? "all"}:${params.cursor ?? ""}`);
      const pool = items.filter((it) => (params.kind ? it.kind === params.kind : true) && !state.dismissed.has(it.id));
      const limit = params.limit ?? 20;
      const start = params.cursor ? Number(params.cursor.replace("c", "")) : 0;
      const slice = pool.slice(start, start + limit);
      const entries: FeedEntry[] = slice.map((it, k) => {
        const slot = slotAt(start + k);
        const prev = pool[Math.max(0, start + k - 3)];
        return {
          item: brief(it),
          slot,
          pairedWith: slot === "other_lens" && prev && prev.id !== it.id ? { id: prev.id, title: prev.title, sourceName: prev.sourceName } : null,
        };
      });
      const next = start + limit < pool.length ? `c${start + limit}` : null;
      return wait(ok({ entries, cursor: next, generatedAt: new Date(now).toISOString() }));
    },
    item: async (id) => {
      state.calls.push(`item:${id}`);
      const it = items.find((x) => x.id === id);
      return wait(it ? ok({ ...it, saved: state.saved.has(id) }) : fail(404, "not_found"));
    },
    saved: async () => wait(ok({ items: items.filter((it) => state.saved.has(it.id)).map(brief) })),
    save: async (id: string) => {
      state.saved.add(id);
      return wait(ok({ saved: true }));
    },
    unsave: async (id: string) => {
      state.saved.delete(id);
      return wait(ok({ saved: false }));
    },
    signals: async (signals) => {
      for (const s of signals) {
        state.signals.push(s);
        if (s.type === "dismiss" || s.type === "less_like_this") state.dismissed.add(s.itemId);
        if (s.type === "save") {
          if (s.value === 0) state.saved.delete(s.itemId);
          else state.saved.add(s.itemId);
        }
      }
      return wait(ok({ accepted: signals.length }));
    },
    sources: {
      list: async () => wait(ok({ sources: state.sources.map((s) => ({ ...s })) })),
      catalog: async () => wait(ok({ entries: catalog() })),
      add: async (input) => {
        state.calls.push(`add:${input.catalogKey ?? input.url ?? ""}`);
        if (input.catalogKey) {
          const seed = SEEDS.find((s) => s.id === input.catalogKey);
          if (!seed) return wait(fail(404, "unknown_catalog_key"));
          if (state.sources.some((s) => s.catalogKey === seed.id || s.id === seed.id)) return wait(fail(409, "already_added"));
          const source = toSource(seed, { lastFetchedAt: null, itemCount: 0, catalogKey: seed.id });
          state.sources.push(source);
          return wait(ok({ source }));
        }
        const url = (input.url ?? "").trim();
        let host = "";
        try {
          host = new URL(/^[a-z]+:\/\//i.test(url) ? url : `https://${url}`).hostname.replace(/^www\./, "");
        } catch {
          return wait(fail(400, "invalid_url"));
        }
        if (!host.includes(".") && !url.startsWith("@")) return wait(fail(400, "invalid_url"));
        const isYt = /youtube\.com|youtu\.be|^@/.test(url);
        const source: NewsSource = {
          id: `s-${state.sources.length + 1}-${host}`,
          kind: isYt ? "youtube" : "rss",
          name: input.name ?? (isYt ? url.replace(/^.*\//, "") : host),
          feedUrl: `${/^[a-z]+:\/\//i.test(url) ? url : `https://${url}`}/feed`,
          siteUrl: `https://${host}`,
          lang: null,
          bias: input.bias ?? null,
          biasNote: null,
          topics: input.topics ?? [],
          paywall: false,
          enabled: true,
          catalogKey: null,
          lastFetchedAt: null,
          lastError: null,
          itemCount: 0,
        };
        state.sources.push(source);
        return wait(ok({ source }));
      },
      update: async (id, patch) => {
        const i = state.sources.findIndex((s) => s.id === id);
        if (i < 0) return wait(fail(404, "not_found"));
        const next = { ...state.sources[i]!, ...patch };
        state.sources[i] = next;
        return wait(ok({ source: next }));
      },
      remove: async (id) => {
        state.sources = state.sources.filter((s) => s.id !== id);
        return wait(ok(null));
      },
      refresh: async (id) => {
        const i = state.sources.findIndex((s) => s.id === id);
        if (i < 0) return wait(fail(404, "not_found"));
        const next: NewsSource = { ...state.sources[i]!, lastFetchedAt: new Date(now).toISOString(), lastError: null, itemCount: state.sources[i]!.itemCount + 3 };
        state.sources[i] = next;
        return wait(ok({ source: next, newItems: 3 }));
      },
    },
    preferences: {
      get: async () => wait(ok({ ...state.prefs })),
      put: async (prefs) => {
        state.prefs = { ...prefs };
        return wait(ok({ ...state.prefs }));
      },
    },
    bubble: async (days = 28) => {
      const topics = [
        { topic: "technology" as const, share: 0.34 },
        { topic: "science" as const, share: 0.27 },
        { topic: "economy" as const, share: 0.14 },
        { topic: "world" as const, share: 0.1 },
        { topic: "culture" as const, share: 0.08 },
        { topic: "health" as const, share: 0.07 },
      ];
      const report: BubbleReport = {
        windowDays: days,
        itemsConsumed: 63,
        topics,
        sources: [
          { sourceId: "s-lab", name: "Laboratório Aberto", share: 0.38, bias: null },
          { sourceId: "s-meridiano", name: "Meridiano", share: 0.27, bias: 0 },
          { sourceId: "s-praca", name: "Praça Pública", share: 0.2, bias: -0.3 },
          { sourceId: "s-aurora", name: "Aurora Diária", share: 0.15, bias: -0.7 },
        ],
        biasMean: -0.28,
        biasStd: 0.22,
        availableBiasMean: 0.02,
        topicEntropy: 2.2,
        sourceEntropy: 1.6,
        bubbleIndex: 0.62,
        alert: true,
      };
      return wait(ok(report));
    },
  };
  void NEWS_TOPICS;
  return { api, state };
}
