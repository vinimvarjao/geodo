export type Locale = "en" | "pt-br";

export interface Content {
  lang: string;
  ogLocale: string;
  path: string;
  title: string;
  description: string;
  nav: { how: string; features: string; faq: string; source: string };
  hero: { title: string; lead: string; cta: string; ctaSecondary: string };
  how: { title: string; steps: { name: string; text: string }[] };
  features: { title: string; items: { name: string; text: string }[] };
  faq: { title: string; items: { q: string; a: string }[] };
  open: { title: string; text: string; cta: string };
  footer: string;
  switchLabel: string;
  switchHref: string;
}

export const REPO = "https://github.com/vinimvarjao/geodo";
export const APP_URL = "https://geodo-app.forjacorp.com";
export const SITE = "https://geodo.forjacorp.com";

export const content: Record<Locale, Content> = {
  en: {
    lang: "en",
    ogLocale: "en_US",
    path: "/",
    title: "Geodo – Plain rock outside, crystal inside",
    description:
      "Geodo is a free, open-source reading companion: read ebooks, follow an anti-bubble news and YouTube feed, then crystallize what you learned and keep a daily streak.",
    nav: { how: "How it works", features: "Features", faq: "FAQ", source: "Source" },
    hero: {
      title: "Plain rock outside, crystal inside.",
      lead: "Geodo turns what you read into what you know. Read books, browse a feed that breaks your bubble, then crystallize each idea in your own words and come back tomorrow for your streak.",
      cta: "Open the app",
      ctaSecondary: "View on GitHub",
    },
    how: {
      title: "Read. Crystallize. Review.",
      steps: [
        { name: "Read", text: "Open EPUB, MOBI or PDF books, or pick from a feed of news and YouTube videos chosen to widen your view. Your position syncs between devices." },
        { name: "Crystallize", text: "Write or speak what you took away. Your own Claude or ChatGPT subscription turns it into a clear, structured note through an MCP connector." },
        { name: "Review", text: "Revisit your crystals on a schedule, keep your streak alive and watch Bolota the armadillo grow with every habit day." },
      ],
    },
    features: {
      title: "Built to make reading stick",
      items: [
        { name: "Ebook reader", text: "EPUB, MOBI, AZW3 and PDF with highlights, notes and Kindle-style sync of your last position across devices." },
        { name: "Anti-bubble feed", text: "News and YouTube suggestions that deliberately mix in viewpoints you would not normally see." },
        { name: "Crystallize", text: "Turn highlights and thoughts into lasting notes by writing or speaking, processed by your own AI subscription." },
        { name: "Streaks with Bolota", text: "A friendly armadillo cheers your daily reading habit, Duolingo style, without guilt trips." },
        { name: "Self-hosted", text: "Run it on your own server. Your books, notes and progress stay with you." },
        { name: "Open source", text: "Licensed GPL-3.0. Read the code, fork it, improve it." },
      ],
    },
    faq: {
      title: "Frequently asked questions",
      items: [
        { q: "What is Geodo?", a: "Geodo is a free, open-source reading companion for Android and the web. It combines an ebook reader, an anti-bubble news and YouTube feed, a way to crystallize what you learned into notes, and daily streaks to build the habit." },
        { q: "Is Geodo free?", a: "Yes. Geodo costs nothing and is licensed under GPL-3.0. You can use the hosted app or self-host it on your own server, with no ads and no paid tier." },
        { q: "Which book formats does Geodo support?", a: "Geodo reads EPUB, MOBI, AZW3 and PDF files. Highlights, notes and your reading position sync between your devices." },
        { q: "How does the AI work without an API key?", a: "Geodo exposes an MCP connector. You add it to the Claude or ChatGPT subscription you already pay for, and that assistant reads your highlights and writes your crystallized notes back. Geodo never asks for an API key and never sends your text to a model on your behalf." },
        { q: "How do streaks work?", a: "You keep a streak by doing one learning action each day, such as reading, crystallizing a note or reviewing one. Each active day extends the streak and helps Bolota the armadillo grow. Miss a day and the streak resets, but your notes and progress are never lost." },
        { q: "How does the news feed avoid bubbles?", a: "The feed mixes sources you follow with deliberately different perspectives on the same topics, and it does not rank by engagement. You can see why each item was suggested and adjust the balance." },
      ],
    },
    open: {
      title: "Open source, end to end",
      text: "Geodo is built in the open under the GPL-3.0 license. Browse the code, report issues, or host your own copy.",
      cta: "github.com/vinimvarjao/geodo",
    },
    footer: "Geodo is free software under the GPL-3.0 license.",
    switchLabel: "Português",
    switchHref: "/pt-br/",
  },
  "pt-br": {
    lang: "pt-BR",
    ogLocale: "pt_BR",
    path: "/pt-br/",
    title: "Geodo – Por fora, pedra comum. Por dentro, cristal.",
    description:
      "Geodo é um companheiro de leitura gratuito e de código aberto: leia ebooks, acompanhe um feed anti-bolha de notícias e YouTube, cristalize o que aprendeu e mantenha uma sequência diária.",
    nav: { how: "Como funciona", features: "Recursos", faq: "Perguntas", source: "Código" },
    hero: {
      title: "Por fora, pedra comum. Por dentro, cristal.",
      lead: "O Geodo transforma o que você lê no que você sabe. Leia livros, navegue por um feed que fura a sua bolha, cristalize cada ideia com as suas palavras e volte amanhã para manter a sequência.",
      cta: "Abrir o app",
      ctaSecondary: "Ver no GitHub",
    },
    how: {
      title: "Ler. Cristalizar. Revisar.",
      steps: [
        { name: "Ler", text: "Abra livros EPUB, MOBI ou PDF, ou escolha entre notícias e vídeos do YouTube selecionados para ampliar a sua visão. Sua posição sincroniza entre os dispositivos." },
        { name: "Cristalizar", text: "Escreva ou fale o que você aprendeu. Sua própria assinatura do Claude ou do ChatGPT transforma isso em uma nota clara e organizada, por meio de um conector MCP." },
        { name: "Revisar", text: "Revisite seus cristais no tempo certo, mantenha a sequência e veja a Bolota, a tatu-bola, crescer a cada dia de hábito." },
      ],
    },
    features: {
      title: "Feito para a leitura fixar",
      items: [
        { name: "Leitor de ebooks", text: "EPUB, MOBI, AZW3 e PDF com destaques, notas e sincronização da última posição entre dispositivos, ao estilo Kindle." },
        { name: "Feed anti-bolha", text: "Sugestões de notícias e YouTube que misturam, de propósito, pontos de vista que você normalmente não veria." },
        { name: "Cristalizar", text: "Transforme destaques e ideias em notas duradouras, escrevendo ou falando, processadas pela sua própria assinatura de IA." },
        { name: "Sequência com a Bolota", text: "Uma tatu-bola simpática comemora o seu hábito diário de leitura, no estilo Duolingo, sem culpa." },
        { name: "Auto-hospedado", text: "Rode no seu próprio servidor. Seus livros, notas e progresso ficam com você." },
        { name: "Código aberto", text: "Licenciado sob GPL-3.0. Leia o código, faça um fork, melhore." },
      ],
    },
    faq: {
      title: "Perguntas frequentes",
      items: [
        { q: "O que é o Geodo?", a: "O Geodo é um companheiro de leitura gratuito e de código aberto para Android e web. Ele reúne um leitor de ebooks, um feed anti-bolha de notícias e YouTube, uma forma de cristalizar o que você aprendeu em notas e sequências diárias para criar o hábito." },
        { q: "O Geodo é gratuito?", a: "Sim. O Geodo não custa nada e é licenciado sob GPL-3.0. Você pode usar o app hospedado ou instalar no seu próprio servidor, sem anúncios e sem plano pago." },
        { q: "Quais formatos de livro o Geodo suporta?", a: "O Geodo lê arquivos EPUB, MOBI, AZW3 e PDF. Destaques, notas e a sua posição de leitura sincronizam entre os seus dispositivos." },
        { q: "Como a IA funciona sem chave de API?", a: "O Geodo oferece um conector MCP. Você o adiciona à assinatura do Claude ou do ChatGPT que já paga, e esse assistente lê os seus destaques e devolve as notas cristalizadas. O Geodo nunca pede chave de API e nunca envia o seu texto a um modelo por conta própria." },
        { q: "Como funcionam as sequências?", a: "Você mantém a sequência fazendo uma ação de aprendizado por dia, como ler, cristalizar uma nota ou revisar uma. Cada dia ativo aumenta a sequência e ajuda a Bolota a crescer. Se você perder um dia, a sequência recomeça, mas suas notas e seu progresso nunca se perdem." },
        { q: "Como o feed de notícias evita bolhas?", a: "O feed mistura fontes que você segue com perspectivas propositalmente diferentes sobre os mesmos temas e não ordena por engajamento. Você vê por que cada item foi sugerido e pode ajustar o equilíbrio." },
      ],
    },
    open: {
      title: "Código aberto, de ponta a ponta",
      text: "O Geodo é desenvolvido em aberto sob a licença GPL-3.0. Explore o código, relate problemas ou hospede a sua própria cópia.",
      cta: "github.com/vinimvarjao/geodo",
    },
    footer: "Geodo é software livre sob a licença GPL-3.0.",
    switchLabel: "English",
    switchHref: "/",
  },
};
