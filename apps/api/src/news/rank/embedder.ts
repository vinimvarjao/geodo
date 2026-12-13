import type { NewsTopic } from "@geodo/client";

export interface Embedder {
  /** Identifier stored with cached prototypes (changes invalidate them). */
  readonly id: string;
  /** Returns one normalized vector per input text (inputs already carry their e5 prefix). */
  embed(texts: string[]): Promise<number[][]>;
}

export const MODEL_NAME = "Xenova/multilingual-e5-small";
export const EMBEDDING_DIM = 384;

/** Descriptive pt/en phrases per topic, embedded as "query: ..." prototypes. */
export const TOPIC_PHRASES: Record<NewsTopic, string> = {
  politics: "política, governo, eleições, congresso e partidos / politics, government, elections and parliament",
  economy: "economia, inflação, juros, emprego e mercado / economy, inflation, interest rates, jobs and markets",
  world: "notícias internacionais, guerras, diplomacia e relações exteriores / world news, wars, diplomacy and foreign affairs",
  science: "ciência, pesquisa, descobertas, espaço e física / science, research, discoveries, space and physics",
  technology: "tecnologia, software, inteligência artificial, internet e gadgets / technology, software, artificial intelligence and the internet",
  health: "saúde, medicina, doenças, hospitais e bem-estar / health, medicine, disease, hospitals and wellbeing",
  culture: "cultura, arte, cinema, música, livros e entretenimento / culture, art, film, music, books and entertainment",
  sports: "esportes, futebol, campeonatos, jogos e atletas / sports, football, championships, matches and athletes",
  education: "educação, escolas, universidades, ensino e estudantes / education, schools, universities and students",
  environment: "meio ambiente, clima, sustentabilidade, energia e natureza / environment, climate change, sustainability, energy and nature",
  business: "negócios, empresas, startups, investimentos e carreira / business, companies, startups, investments and careers",
  opinion: "opinião, análise, editorial, coluna e debate de ideias / opinion, analysis, editorial, columns and debate",
};

export const passageText = (title: string, summary: string | null, contentText: string | null): string =>
  `passage: ${[title, summary ?? "", (contentText ?? "").slice(0, 1500)].filter(Boolean).join("\n")}`;

export const queryText = (topic: NewsTopic): string => `query: ${TOPIC_PHRASES[topic]}`;

/**
 * Real embedder: multilingual-e5-small via transformers.js (ONNX, int8, one thread).
 * The model downloads once into NEWS_MODEL_DIR and is loaded lazily on first use.
 */
export function createTransformersEmbedder(modelDir = process.env.NEWS_MODEL_DIR ?? "/data/files/.models"): Embedder {
  type Extractor = (
    input: string | string[],
    opts: { pooling: "mean"; normalize: boolean },
  ) => Promise<{ tolist(): number[][] }>;
  let loading: Promise<Extractor> | null = null;
  const load = (): Promise<Extractor> => {
    loading ??= (async () => {
      const tf = await import("@huggingface/transformers");
      tf.env.cacheDir = modelDir;
      const extractor = await tf.pipeline("feature-extraction", MODEL_NAME, {
        dtype: "q8",
        session_options: { intraOpNumThreads: 1, interOpNumThreads: 1 },
      });
      return extractor as unknown as Extractor;
    })().catch((err) => {
      loading = null;
      throw err;
    });
    return loading;
  };
  return {
    id: `${MODEL_NAME}:q8`,
    async embed(texts) {
      const extractor = await load();
      const out: number[][] = [];
      for (const t of texts) {
        const tensor = await extractor(t, { pooling: "mean", normalize: true });
        out.push(tensor.tolist()[0]!);
        await new Promise((r) => setImmediate(r));
      }
      return out;
    },
  };
}
