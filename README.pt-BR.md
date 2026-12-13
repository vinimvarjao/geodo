# Geodo

[![Licença: GPL-3.0-or-later](https://img.shields.io/badge/licen%C3%A7a-GPL--3.0--or--later-blue.svg)](LICENSE)
[![Última versão](https://img.shields.io/github/v/release/vinimvarjao/geodo?display_name=tag&label=vers%C3%A3o)](https://github.com/vinimvarjao/geodo/releases/latest)
[![CI](https://github.com/vinimvarjao/geodo/actions/workflows/ci.yml/badge.svg)](https://github.com/vinimvarjao/geodo/actions/workflows/ci.yml)

**Por fora, pedra comum. Por dentro, cristal.** O Geodo é um companheiro de leitura gratuito e de código aberto que transforma conhecimento em hábito: leia livros, notícias e vídeos e abra cada ideia escrevendo ou falando o que você aprendeu.

[Read in English](README.md)

![Telas do Geodo: Hoje, leitor, cristal e revisão](docs/screenshots/hero-pt-br.webp)

## Links rápidos

- [Baixar o APK para Android](https://github.com/vinimvarjao/geodo/releases/latest) (assinado)
- [Abrir o app web](https://geodo-app.forjacorp.com) (computador e iOS: instale como PWA)
- [Site e documentação](https://geodo.forjacorp.com/pt-br/docs/)
- [Conector do Claude](docs/mcp.pt-BR.md)

## Recursos

- **Leitor** de EPUB, MOBI, AZW3, PDF e CBZ com destaques e notas, temas claro, escuro e sépia, hifenização e zoom em PDF com pinça ou toque duplo. Importe seus próprios arquivos, com capas.
- **Sincronização** estilo Kindle: livros, posições, destaques, reflexões e cartões acompanham você entre dispositivos pelo seu próprio servidor. Offline-first e auto-hospedável com Docker Compose.
- **Cristalizar:** escreva ou fale (fala nativa do Android, Web Speech onde houver) o que você lembra, ou explique como se fosse para alguém de 12 anos. Seu próprio assistente transforma isso em um cristal (resumo, feedback, equívocos, lacunas, conexões, perguntas, flashcards) por um conector MCP personalizado no Claude (OAuth) ou copiando e colando com o Claude ou o ChatGPT. Sem chave de API; usa a sua assinatura.
- **Repetição espaçada** com FSRS.
- **Hábito:** meta diária (10 minutos e 40 palavras), dia mínimo, sequência com proteções, descanso, pausa e reparo em 48 horas, XP, níveis, missões, selos, revisão semanal, humores da Bolota e lembretes no Android (no máximo 2 por dia, param após 3 ignorados). [Regras](docs/gamification.pt-BR.md).
- **Notícias e vídeos** (em lançamento): portais RSS/Atom e canais do YouTube, ordenação no servidor que mistura afinidade com serendipidade garantida, "outra lente" (a mesma notícia em uma fonte de linha editorial diferente, identificada), sugestões aleatórias, estimativas de linha editorial editáveis e índice de bolha da sua dieta de leitura com "me tire da bolha".
- **Privado:** sem anúncios, sem rastreamento, seus dados no seu servidor.

| Hoje | Leitor | Cristalizar | Revisão |
| --- | --- | --- | --- |
| ![Hoje](docs/screenshots/today-pt-br.webp) | ![Leitor](docs/screenshots/reader-pt-br.webp) | ![Cristalizar](docs/screenshots/crystallize-pt-br.webp) | ![Revisão](docs/screenshots/review-pt-br.webp) |

## Auto-hospedagem em poucos passos

```sh
git clone https://github.com/vinimvarjao/geodo.git && cd geodo
cp infra/.env.example infra/.env      # defina POSTGRES_PASSWORD, PUBLIC_URL, CORS_ORIGIN, VITE_API_URL
docker compose -f infra/docker-compose.yml --env-file infra/.env up -d --build
```

Variáveis, proxy reverso e notas do Coolify: [docs/self-hosting.pt-BR.md](docs/self-hosting.pt-BR.md).

## Desenvolvimento

Requisitos: Node 24 e pnpm 12 (veja `.nvmrc` e `packageManager`).

```sh
pnpm install
pnpm dev                                   # todos os servidores de desenvolvimento via Turborepo
pnpm typecheck && pnpm test && pnpm build  # o que o CI roda
pnpm turbo run build --filter=@geodo/site  # um único pacote
```

## Arquitetura

Monorepo com pnpm + Turborepo.

| Caminho | O que é |
| --- | --- |
| `apps/app` | O app: React, Vite e Dexie (offline-first), empacotado para Android com Capacitor e como PWA |
| `apps/api` | O servidor: sincronização, autenticação, conector MCP, coleta e ranking de notícias, sobre PostgreSQL |
| `apps/site` | O site e a documentação do projeto (Astro, estático, inglês e português do Brasil) |
| `packages/core` | Lógica de domínio: FSRS, motor de hábito, missões, selos, esquema do cristal |
| `packages/client` | Cliente tipado da API |
| `packages/db` | Esquema e migrações do banco |
| `packages/reader` | O leitor de livros |
| `packages/ui` | Componentes de interface compartilhados |
| `packages/i18n` | Traduções (pt-BR e en) |
| `infra` | Docker Compose e notas de deploy |

## Contribuindo

Issues e pull requests são bem-vindos. Veja o [CONTRIBUTING.md](CONTRIBUTING.md).

## Licença

Código: [GPL-3.0-or-later](LICENSE). O nome Geodo e a arte da mascote Bolota não são cobertos pela licença do código; forks devem usar outro nome e outra mascote.
