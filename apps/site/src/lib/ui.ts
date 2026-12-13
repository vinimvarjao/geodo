import type { Locale } from "./site";

export interface Ui {
  home: { title: string; description: string };
  nav: { how: string; features: string; screens: string; faq: string; docs: string; source: string };
  hero: { kicker: string; title: string; lead: string; android: string; web: string; github: string; note: string };
  how: { title: string; steps: { name: string; text: string }[] };
  features: { id: string; name: string; text: string; points: string[]; shot: string; shotAlt: string }[];
  screens: { title: string; lead: string; items: { shot: string; label: string; alt: string }[]; dark: { shot: string; alt: string; label: string } };
  faq: { title: string; more: string };
  cta: { title: string; text: string };
  footer: { tagline: string; license: string; product: string; project: string; privacy: string; docs: string; releases: string; connector: string; llms: string };
  docs: { index: string; indexLead: string; home: string; onThisPage: string; switch: string };
  skip: string;
  switchLabel: string;
  logoAlt: string;
}

export const ui: Record<Locale, Ui> = {
  en: {
    home: {
      title: "Geodo: a reading companion that turns knowledge into a habit",
      description:
        "Free, open-source reader for books, news and videos. Crystallize what you learned with your own AI (no API key), review with spaced repetition and keep a daily streak with Bolota.",
    },
    nav: { how: "How it works", features: "Features", screens: "Screens", faq: "FAQ", docs: "Docs", source: "GitHub" },
    hero: {
      kicker: "Free and open source",
      title: "Plain rock outside, crystal inside.",
      lead: "Geodo is a reading companion that turns knowledge into a habit. Read books, news and videos, crack each idea open in your own words with your own AI, and let spaced review make it stick.",
      android: "Download for Android",
      web: "Open in the browser",
      github: "View on GitHub",
      note: "Android APK, or web app for desktop and iOS. No ads, no tracking.",
    },
    how: {
      title: "Read. Crystallize. Review.",
      steps: [
        { name: "Read", text: "Open EPUB, MOBI, AZW3, PDF or CBZ books, or a feed of news and videos. Highlight and take notes; your position follows you across devices." },
        { name: "Crystallize", text: "Write or speak what you remember, or explain it as if to a 12-year-old. Your own assistant turns it into a crystal: summary, feedback, gaps and flashcards." },
        { name: "Review", text: "Flashcards come back at the right time with FSRS spaced repetition, while a daily goal, streak and Bolota keep the habit going." },
      ],
    },
    features: [
      {
        id: "reader", name: "A reader that respects your books",
        text: "Import your own files and read them the way you like. Covers, themes and highlights are built in.",
        points: ["EPUB, MOBI, AZW3, PDF and CBZ", "Highlights and notes in four colors", "Light, dark and sepia themes, hyphenation", "PDF pinch and double-tap zoom"],
        shot: "reader", shotAlt: "Geodo reader showing a highlighted paragraph from Alice's Adventures in Wonderland",
      },
      {
        id: "crystallize", name: "Crystallize with your own AI",
        text: "Say what you remember, in text or by voice. Then let Claude or ChatGPT turn it into a crystal, using the subscription you already have.",
        points: ["Write, or speak with Android native speech and Web Speech", "Claude connector (OAuth) or copy and paste, no API key", "Summary, feedback, misconceptions, gaps, connections, questions", "Flashcards created automatically"],
        shot: "crystal", shotAlt: "A crystal in Geodo with summary, feedback, points to fix and gaps",
      },
      {
        id: "review", name: "Review that sticks",
        text: "Cards from your crystals come back when you are about to forget them, scheduled by FSRS.",
        points: ["Again, Hard, Good, Easy with the next interval shown", "Keyboard shortcuts and swipe gestures", "Due cards counted on the Review tab"],
        shot: "review", shotAlt: "A flashcard in Geodo with the answer revealed and four rating buttons",
      },
      {
        id: "habit", name: "A habit, with Bolota",
        text: "A daily goal of 10 minutes and 40 words, a minimum day for busy times, and Bolota the armadillo shining brighter as you go.",
        points: ["Streak with freezes, rest day, pause and 48 hour repair", "XP, levels, quests and badges, weekly review", "Android reminders: at most 2 a day, they stop after 3 ignored"],
        shot: "today", shotAlt: "The Today screen with Bolota, a 12 day streak and the daily goal",
      },
      {
        id: "news", name: "News without the bubble",
        text: "Follow RSS and Atom portals and YouTube channels. The server mixes what you like with guaranteed serendipity.",
        points: ["Ranking by affinity plus guaranteed serendipity", "\"Other lens\": the same story from a source with a different editorial lean, labeled", "Random picks and editable source-lean estimates", "A bubble index of your reading diet and \"take me out of the bubble\""],
        shot: "quests", shotAlt: "Quests card with daily, weekly and monthly goals",
      },
      {
        id: "sync", name: "Sync and self-hosting",
        text: "Kindle-style sync of books, positions, highlights, reflections and cards through your own server. Offline-first, so nothing waits for a connection.",
        points: ["Self-hostable with Docker Compose", "Works offline, syncs when you are back", "Your data stays on your server"],
        shot: "library", shotAlt: "Geodo library with four book covers",
      },
      {
        id: "privacy", name: "Private by design",
        text: "No ads, no analytics, no third-party trackers. Books and notes live on your device and on the server you control, and the code is open for anyone to check.",
        points: ["No API key ever stored", "GPL-3.0-or-later license", "Delete your data any time"],
        shot: "profile", shotAlt: "Profile screen with level, streak, badges and settings",
      },
    ],
    screens: {
      title: "See it in action",
      lead: "Real screens from the app, with demo data and a public-domain book.",
      items: [
        { shot: "today", label: "Today", alt: "Today screen" },
        { shot: "reader", label: "Reader", alt: "Reader screen" },
        { shot: "crystallize", label: "Crystallize", alt: "Crystallize screen with the Feynman prompt selected" },
        { shot: "crystal", label: "Crystal", alt: "Crystal view" },
        { shot: "review", label: "Review", alt: "Review card" },
        { shot: "profile", label: "Profile", alt: "Profile screen" },
        { shot: "quests", label: "Quests", alt: "Quests" },
      ],
      dark: { shot: "today", label: "Dark theme", alt: "Today screen in the dark theme" },
    },
    faq: { title: "Frequently asked questions", more: "More answers in the docs" },
    cta: { title: "Ready to crack your first idea open?", text: "Install in a minute. Free, open source, and yours." },
    footer: {
      tagline: "Plain rock outside, crystal inside.",
      license: "Geodo is free software under the GPL-3.0-or-later license.",
      product: "Product", project: "Project", privacy: "Privacy", docs: "Documentation", releases: "Releases", connector: "Claude connector", llms: "llms.txt",
    },
    docs: { index: "Documentation", indexLead: "Everything you need to install, use and host Geodo.", home: "Home", onThisPage: "Docs", switch: "Português" },
    skip: "Skip to content",
    switchLabel: "Português",
    logoAlt: "Geodo",
  },
  "pt-br": {
    home: {
      title: "Geodo: um companheiro de leitura que transforma conhecimento em hábito",
      description:
        "Leitor gratuito e de código aberto para livros, notícias e vídeos. Cristalize o que aprendeu com a sua própria IA (sem chave de API), revise com repetição espaçada e mantenha uma sequência diária com a Bolota.",
    },
    nav: { how: "Como funciona", features: "Recursos", screens: "Telas", faq: "Perguntas", docs: "Docs", source: "GitHub" },
    hero: {
      kicker: "Gratuito e de código aberto",
      title: "Por fora, pedra comum. Por dentro, cristal.",
      lead: "O Geodo é um companheiro de leitura que transforma conhecimento em hábito. Leia livros, notícias e vídeos, abra cada ideia com as suas palavras e a sua própria IA, e deixe a revisão espaçada fazer ela ficar.",
      android: "Baixar para Android",
      web: "Abrir no navegador",
      github: "Ver no GitHub",
      note: "APK para Android ou app web para computador e iOS. Sem anúncios, sem rastreamento.",
    },
    how: {
      title: "Ler. Cristalizar. Revisar.",
      steps: [
        { name: "Ler", text: "Abra livros EPUB, MOBI, AZW3, PDF ou CBZ, ou um feed de notícias e vídeos. Destaque e anote; sua posição acompanha você entre dispositivos." },
        { name: "Cristalizar", text: "Escreva ou fale o que lembra, ou explique como se fosse para alguém de 12 anos. Seu assistente transforma isso em um cristal: resumo, feedback, lacunas e flashcards." },
        { name: "Revisar", text: "Os flashcards voltam na hora certa com a repetição espaçada FSRS, enquanto meta diária, sequência e Bolota mantêm o hábito." },
      ],
    },
    features: [
      {
        id: "reader", name: "Um leitor que respeita os seus livros",
        text: "Importe seus próprios arquivos e leia do seu jeito. Capas, temas e destaques já vêm prontos.",
        points: ["EPUB, MOBI, AZW3, PDF e CBZ", "Destaques e notas em quatro cores", "Temas claro, escuro e sépia, hifenização", "Zoom em PDF com pinça e toque duplo"],
        shot: "reader", shotAlt: "Leitor do Geodo mostrando um parágrafo destacado de Alice no País das Maravilhas",
      },
      {
        id: "crystallize", name: "Cristalize com a sua própria IA",
        text: "Diga o que lembra, em texto ou por voz. Depois deixe o Claude ou o ChatGPT transformar isso em um cristal, com a assinatura que você já tem.",
        points: ["Escreva, ou fale com a fala nativa do Android e a Web Speech", "Conector do Claude (OAuth) ou copiar e colar, sem chave de API", "Resumo, feedback, equívocos, lacunas, conexões, perguntas", "Flashcards criados automaticamente"],
        shot: "crystal", shotAlt: "Um cristal no Geodo com resumo, feedback, pontos para corrigir e lacunas",
      },
      {
        id: "review", name: "Revisão que fixa",
        text: "Os cartões dos seus cristais voltam quando você está prestes a esquecer, agendados pelo FSRS.",
        points: ["De novo, Difícil, Bom, Fácil com o próximo intervalo", "Atalhos de teclado e gestos de deslizar", "Cartões a revisar contados na aba Revisar"],
        shot: "review", shotAlt: "Um flashcard no Geodo com a resposta revelada e quatro botões de avaliação",
      },
      {
        id: "habit", name: "Um hábito, com a Bolota",
        text: "Meta diária de 10 minutos e 40 palavras, dia mínimo para os dias corridos e a tatu-bola Bolota brilhando mais conforme você avança.",
        points: ["Sequência com proteções, descanso, pausa e reparo em 48 horas", "XP, níveis, missões e selos, revisão semanal", "Lembretes no Android: no máximo 2 por dia, param após 3 ignorados"],
        shot: "today", shotAlt: "Tela Hoje com a Bolota, uma sequência de 12 dias e a meta diária",
      },
      {
        id: "news", name: "Notícias sem bolha",
        text: "Siga portais RSS e Atom e canais do YouTube. O servidor mistura o que você gosta com serendipidade garantida.",
        points: ["Ordenação por afinidade mais serendipidade garantida", "\"Outra lente\": a mesma notícia em uma fonte de linha editorial diferente, identificada", "Sugestões aleatórias e estimativas de linha editorial editáveis", "Índice de bolha da sua dieta de leitura e \"me tire da bolha\""],
        shot: "quests", shotAlt: "Cartão de missões com metas diárias, semanais e mensais",
      },
      {
        id: "sync", name: "Sincronização e auto-hospedagem",
        text: "Sincronização estilo Kindle de livros, posições, destaques, reflexões e cartões pelo seu próprio servidor. Offline-first: nada espera por conexão.",
        points: ["Auto-hospedável com Docker Compose", "Funciona offline e sincroniza quando você volta", "Seus dados ficam no seu servidor"],
        shot: "library", shotAlt: "Biblioteca do Geodo com quatro capas de livros",
      },
      {
        id: "privacy", name: "Privado por princípio",
        text: "Sem anúncios, sem análise de uso, sem rastreadores de terceiros. Livros e notas ficam no seu dispositivo e no servidor que você controla, e o código é aberto para qualquer um conferir.",
        points: ["Nenhuma chave de API é guardada", "Licença GPL-3.0-or-later", "Apague seus dados quando quiser"],
        shot: "profile", shotAlt: "Tela de perfil com nível, sequência, selos e configurações",
      },
    ],
    screens: {
      title: "Veja funcionando",
      lead: "Telas reais do app, com dados de demonstração e um livro em domínio público.",
      items: [
        { shot: "today", label: "Hoje", alt: "Tela Hoje" },
        { shot: "reader", label: "Leitor", alt: "Tela do leitor" },
        { shot: "crystallize", label: "Cristalizar", alt: "Tela de cristalizar com o roteiro Feynman escolhido" },
        { shot: "crystal", label: "Cristal", alt: "Visualização do cristal" },
        { shot: "review", label: "Revisão", alt: "Cartão de revisão" },
        { shot: "profile", label: "Perfil", alt: "Tela de perfil" },
        { shot: "quests", label: "Missões", alt: "Missões" },
      ],
      dark: { shot: "today", label: "Tema escuro", alt: "Tela Hoje no tema escuro" },
    },
    faq: { title: "Perguntas frequentes", more: "Mais respostas na documentação" },
    cta: { title: "Pronto para abrir a sua primeira ideia?", text: "Instale em um minuto. Gratuito, de código aberto e seu." },
    footer: {
      tagline: "Por fora, pedra comum. Por dentro, cristal.",
      license: "O Geodo é software livre sob a licença GPL-3.0-or-later.",
      product: "Produto", project: "Projeto", privacy: "Privacidade", docs: "Documentação", releases: "Versões", connector: "Conector do Claude", llms: "llms.txt",
    },
    docs: { index: "Documentação", indexLead: "Tudo o que você precisa para instalar, usar e hospedar o Geodo.", home: "Início", onThisPage: "Docs", switch: "English" },
    skip: "Pular para o conteúdo",
    switchLabel: "English",
    logoAlt: "Geodo",
  },
};
