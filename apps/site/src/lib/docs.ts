import { path, type Locale } from "./site";

export interface DocMeta {
  slug: string;
  file: string;
  title: Record<Locale, string>;
  description: Record<Locale, string>;
}

export const DOCS: DocMeta[] = [
  {
    slug: "getting-started",
    file: "getting-started",
    title: { en: "Getting started", "pt-br": "Primeiros passos" },
    description: {
      en: "Install Geodo on Android from the signed APK or as a web app on desktop and iOS, then run your first read, crystallize and review loop.",
      "pt-br": "Instale o Geodo no Android pelo APK assinado ou como app web no computador e no iOS e faça seu primeiro ciclo de ler, cristalizar e revisar.",
    },
  },
  {
    slug: "connector",
    file: "mcp",
    title: { en: "Claude connector", "pt-br": "Conector do Claude" },
    description: {
      en: "Add the Geodo MCP connector to Claude with OAuth and crystallize your reflections with your own subscription, no API key.",
      "pt-br": "Adicione o conector MCP do Geodo ao Claude com OAuth e cristalize suas reflexões com a sua assinatura, sem chave de API.",
    },
  },
  {
    slug: "self-hosting",
    file: "self-hosting",
    title: { en: "Self-hosting", "pt-br": "Auto-hospedagem" },
    description: {
      en: "Run Geodo on your own server with Docker Compose: environment variables, reverse proxy and Coolify notes.",
      "pt-br": "Rode o Geodo no seu servidor com Docker Compose: variáveis de ambiente, proxy reverso e notas para o Coolify.",
    },
  },
  {
    slug: "gamification",
    file: "gamification",
    title: { en: "Habit and gamification rules", "pt-br": "Regras de hábito e gamificação" },
    description: {
      en: "The exact rules: daily goal, minimum day, streak freezes, rest day, pause, 48 hour repair, XP, quests, badges and reminders.",
      "pt-br": "As regras exatas: meta diária, dia mínimo, proteções da sequência, descanso, pausa, reparo em 48 horas, XP, missões, selos e lembretes.",
    },
  },
  {
    slug: "faq",
    file: "faq",
    title: { en: "FAQ", "pt-br": "Perguntas frequentes" },
    description: {
      en: "Answers about Geodo: price, formats, AI without an API key, offline use, sync, self-hosting, the anti-bubble feed, iOS, privacy and license.",
      "pt-br": "Respostas sobre o Geodo: preço, formatos, IA sem chave de API, uso offline, sincronização, auto-hospedagem, feed anti-bolha, iOS, privacidade e licença.",
    },
  },
];

export const PRIVACY = {
  file: "privacy",
  title: { en: "Privacy", "pt-br": "Privacidade" } as Record<Locale, string>,
  description: {
    en: "Geodo has no ads and no tracking. Your books, notes and progress stay on your device and on the server you choose.",
    "pt-br": "O Geodo não tem anúncios nem rastreamento. Seus livros, notas e progresso ficam no seu dispositivo e no servidor que você escolher.",
  } as Record<Locale, string>,
};

interface MdModule {
  compiledContent(): string | Promise<string>;
  rawContent(): string;
}
const modules = import.meta.glob<MdModule>("../../../../docs/*.md", { eager: true });

export async function loadDoc(file: string, locale: Locale): Promise<{ html: string; raw: string }> {
  const suffix = locale === "en" ? "" : ".pt-BR";
  const mod = modules[`../../../../docs/${file}${suffix}.md`];
  if (!mod) throw new Error(`Missing doc ${file}${suffix}.md`);
  const map: Record<string, string> = { mcp: "connector" };
  const link = (name: string) => path(locale, name === "privacy" ? "privacy" : `docs/${map[name] ?? name}`);
  const html = (await mod.compiledContent()).replace(/href="([a-z-]+)(?:\.pt-BR)?\.md(#[^"]*)?"/g, (_m, n: string, h = "") => `href="${link(n)}${h}"`);
  return { html, raw: mod.rawContent() };
}

const stripMd = (s: string): string =>
  s.replace(/\[([^\]]+)\]\([^)]+\)/g, "$1").replace(/[`*]/g, "").replace(/<([^>]+)>/g, "$1").trim();

/** Parses the FAQ markdown (`## question` followed by the answer) into plain-text pairs. */
export async function faqItems(locale: Locale): Promise<{ q: string; a: string }[]> {
  const raw = (await loadDoc("faq", locale)).raw;
  return raw
    .split(/^## /m)
    .slice(1)
    .map((block) => {
      const [q, ...rest] = block.split("\n");
      return { q: stripMd(q ?? ""), a: stripMd(rest.join(" ").replace(/\s+/g, " ")) };
    });
}
