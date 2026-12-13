import { abs, APP_URL, htmlLang, path, REPO, RELEASES, type Locale } from "./site";

export function softwareApplication(locale: Locale, description: string) {
  return {
    "@context": "https://schema.org",
    "@type": "SoftwareApplication",
    name: "Geodo",
    description,
    url: abs(path(locale)),
    applicationCategory: "EducationalApplication",
    operatingSystem: "Android, Web",
    inLanguage: htmlLang[locale],
    license: "https://www.gnu.org/licenses/gpl-3.0.html",
    codeRepository: REPO,
    downloadUrl: RELEASES,
    installUrl: APP_URL,
    image: abs(`/og-${locale}.png`),
    offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
  };
}

export function faqPage(locale: Locale, items: { q: string; a: string }[]) {
  return {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    inLanguage: htmlLang[locale],
    mainEntity: items.map((i) => ({ "@type": "Question", name: i.q, acceptedAnswer: { "@type": "Answer", text: i.a } })),
  };
}

export function breadcrumbs(locale: Locale, crumbs: { name: string; rest: string }[]) {
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: crumbs.map((c, i) => ({ "@type": "ListItem", position: i + 1, name: c.name, item: abs(path(locale, c.rest)) })),
  };
}

const HOWTO: Record<Locale, { name: string; steps: { name: string; text: string }[] }> = {
  en: {
    name: "How to install Geodo on Android",
    steps: [
      { name: "Download the APK", text: "Open the latest release on GitHub on your phone and download the signed .apk file." },
      { name: "Allow installs from this source", text: "In Settings, Apps, Special app access, Install unknown apps, choose your browser or file manager and allow it." },
      { name: "Install", text: "Open the downloaded file and tap Install." },
      { name: "Open Geodo", text: "Open the app, add a book from the Library and start your first read, crystallize and review loop." },
    ],
  },
  "pt-br": {
    name: "Como instalar o Geodo no Android",
    steps: [
      { name: "Baixar o APK", text: "No celular, abra a versão mais recente no GitHub e baixe o arquivo .apk assinado." },
      { name: "Permitir instalar desta fonte", text: "Em Configurações, Apps, Acesso especial, Instalar apps desconhecidos, escolha o navegador ou gerenciador de arquivos e permita." },
      { name: "Instalar", text: "Abra o arquivo baixado e toque em Instalar." },
      { name: "Abrir o Geodo", text: "Abra o app, adicione um livro na Biblioteca e faça o seu primeiro ciclo de ler, cristalizar e revisar." },
    ],
  },
};

export function howTo(locale: Locale) {
  const h = HOWTO[locale];
  return {
    "@context": "https://schema.org",
    "@type": "HowTo",
    name: h.name,
    inLanguage: htmlLang[locale],
    step: h.steps.map((s, i) => ({ "@type": "HowToStep", position: i + 1, name: s.name, text: s.text, url: RELEASES })),
  };
}
