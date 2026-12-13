# Geodo

[![License: GPL-3.0-or-later](https://img.shields.io/badge/license-GPL--3.0--or--later-blue.svg)](LICENSE)
[![Latest release](https://img.shields.io/github/v/release/vinimvarjao/geodo?display_name=tag)](https://github.com/vinimvarjao/geodo/releases/latest)
[![CI](https://github.com/vinimvarjao/geodo/actions/workflows/ci.yml/badge.svg)](https://github.com/vinimvarjao/geodo/actions/workflows/ci.yml)

**Plain rock outside, crystal inside.** Geodo is a free, open-source reading companion that turns knowledge into a habit: read books, news and videos, then crack each idea open by writing or speaking what you learned.

[Leia em português](README.pt-BR.md)

![Geodo screens: Today, reader, crystal and review](docs/screenshots/hero-en.webp)

## Quick links

- [Download the Android APK](https://github.com/vinimvarjao/geodo/releases/latest) (signed)
- [Open the web app](https://geodo-app.forjacorp.com) (desktop and iOS: install it as a PWA)
- [Website and docs](https://geodo.forjacorp.com/docs/)
- [Claude connector](docs/mcp.md)

## Features

- **Reader** for EPUB, MOBI, AZW3, PDF and CBZ with highlights and notes, light, dark and sepia themes, hyphenation and PDF pinch or double-tap zoom. Import your own files, with covers.
- **Sync** Kindle-style: books, positions, highlights, reflections and cards follow you across devices through your own server. Offline-first and self-hostable with Docker Compose.
- **Crystallize:** write or speak (Android native speech, Web Speech where available) what you remember, or explain it as if to a 12-year-old. Your own assistant turns it into a crystal (summary, feedback, misconceptions, gaps, connections, questions, flashcards) through a custom MCP connector in Claude (OAuth) or copy and paste with Claude or ChatGPT. No API key; it uses your own subscription.
- **Spaced repetition** with FSRS.
- **Habit:** a daily goal (10 minutes and 40 words), a minimum day, a streak with freezes, rest day, pause and 48 hour repair, XP, levels, quests, badges, a weekly review, Bolota's moods and Android reminders (at most 2 a day, they stop after 3 ignored). [Rules](docs/gamification.md).
- **News and videos** (being released): RSS/Atom portals and YouTube channels, server-side ranking that mixes affinity with guaranteed serendipity, an "other lens" (the same story from a source with a different editorial lean, labeled), random picks, editable source-lean estimates and a bubble index of your reading diet with "take me out of the bubble".
- **Private:** no ads, no tracking, your data on your server.

| Today | Reader | Crystallize | Review |
| --- | --- | --- | --- |
| ![Today](docs/screenshots/today-en.webp) | ![Reader](docs/screenshots/reader-en.webp) | ![Crystallize](docs/screenshots/crystallize-en.webp) | ![Review](docs/screenshots/review-en.webp) |

## Self-hosting quick start

```sh
git clone https://github.com/vinimvarjao/geodo.git && cd geodo
cp infra/.env.example infra/.env      # set POSTGRES_PASSWORD, PUBLIC_URL, CORS_ORIGIN, VITE_API_URL
docker compose -f infra/docker-compose.yml --env-file infra/.env up -d --build
```

Variables, reverse proxy and Coolify notes: [docs/self-hosting.md](docs/self-hosting.md).

## Development

Requirements: Node 24 and pnpm 12 (see `.nvmrc` and `packageManager`).

```sh
pnpm install
pnpm dev                                   # all dev servers via Turborepo
pnpm typecheck && pnpm test && pnpm build  # what CI runs
pnpm turbo run build --filter=@geodo/site  # a single package
```

## Architecture

A pnpm + Turborepo monorepo.

| Path | What it is |
| --- | --- |
| `apps/app` | The app: React, Vite and Dexie (offline-first), packaged for Android with Capacitor and as a PWA |
| `apps/api` | The server: sync, auth, MCP connector, news ingestion and ranking, on PostgreSQL |
| `apps/site` | This project's website and docs (Astro, static, English and Brazilian Portuguese) |
| `packages/core` | Domain logic: FSRS, habit engine, quests, badges, crystal schema |
| `packages/client` | Typed client for the API |
| `packages/db` | Database schema and migrations |
| `packages/reader` | The book reader |
| `packages/ui` | Shared UI components |
| `packages/i18n` | Translations (pt-BR and en) |
| `infra` | Docker Compose and deployment notes |

## Contributing

Issues and pull requests are welcome. See [CONTRIBUTING.md](CONTRIBUTING.md).

## License

Code: [GPL-3.0-or-later](LICENSE). The Geodo name and the Bolota mascot artwork are not covered by the code license; forks must use a different name and mascot.
