import { DOCS, PRIVACY } from "../lib/docs";
import { abs, APP_URL, API_URL, path, REPO, RELEASES } from "../lib/site";

export function GET() {
  const docs = (l: "en" | "pt-br") => DOCS.map((d) => `- [${d.title[l]}](${abs(path(l, `docs/${d.slug}`))}): ${d.description[l]}`).join("\n");
  const body = `# Geodo

> Geodo is a free, open-source (GPL-3.0-or-later) reading companion that turns knowledge into a habit. It has a reader for EPUB, MOBI, AZW3, PDF and CBZ with highlights and notes, Kindle-style offline-first sync through your own self-hostable server, "crystallization" (you write or speak what you remember and your own Claude or ChatGPT subscription turns it into a summary, feedback, gaps and flashcards, with no API key, through a custom MCP connector or copy and paste), FSRS spaced repetition, a daily-goal habit system with Bolota the armadillo mascot, and an anti-bubble news and YouTube feed. Platforms: Android APK, web app/PWA on desktop and iOS. No ads, no tracking.

## English

- [Home](${abs("/")}): overview, how it works, features, FAQ
${docs("en")}
- [${PRIVACY.title.en}](${abs(path("en", "privacy"))}): ${PRIVACY.description.en}

## Português (Brasil)

- [Início](${abs("/pt-br/")}): visão geral, como funciona, recursos, perguntas frequentes
${docs("pt-br")}
- [${PRIVACY.title["pt-br"]}](${abs(path("pt-br", "privacy"))}): ${PRIVACY.description["pt-br"]}

## Links

- [Full documentation as one text file](${abs("/llms-full.txt")})
- [Download the Android APK](${RELEASES})
- [Web app](${APP_URL})
- [API and MCP connector](${API_URL}/mcp)
- [Source code](${REPO}): GPL-3.0-or-later
`;
  return new Response(body, { headers: { "Content-Type": "text/plain; charset=utf-8" } });
}
