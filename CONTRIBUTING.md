# Contributing to Geodo

Thanks for helping. Geodo is GPL-3.0-or-later; by contributing you agree your work is released under the same license.

## Setup

1. Install Node 24 (`.nvmrc`) and pnpm 12.
2. `pnpm install`
3. `pnpm dev` runs the dev servers; `pnpm typecheck && pnpm test && pnpm build` is what CI checks. Use `pnpm turbo run <task> --filter=@geodo/<package>` for one package.

## Guidelines

- Open an issue first for large changes or new features.
- Keep pull requests focused, with tests where logic changes.
- Code, comments and commit messages are in English. User-facing copy must exist in both Brazilian Portuguese and English (`packages/i18n`, and `apps/site` plus `docs/*.pt-BR.md` for the site) and read naturally in each language.
- Use [Conventional Commits](https://www.conventionalcommits.org/) (`feat:`, `fix:`, `docs:`, `chore:`).
- Follow the existing style; the app is offline-first, so avoid features that need a connection to work.
- Accessibility matters: keep touch targets, contrast and labels.
- Never commit secrets or real personal data (screenshots included).

## Reporting issues

Describe what you expected, what happened, your platform (Android version or browser) and the app version. For security problems, do not open a public issue: contact the maintainer through the GitHub profile.

## Trademark

The Geodo name and the Bolota artwork are not covered by the GPL. Forks must use a different name and mascot.
