# Nest Boot Documentation Site (`@nest-boot/docs`)

This Next.js / Fumadocs application serves the bilingual (English and Simplified Chinese) Nest Boot v8 documentation for both human developers and AI coding agents.

## Local Development

From the repository root:

```bash
pnpm install
pnpm dev:docs
```

English pages live under `/en/docs` (with `/docs` redirecting automatically via Fumadocs `createI18nMiddleware`); Simplified Chinese pages live under `/zh-Hans/docs`.

## Documentation Sources

- `content/docs/**/*.mdx` & `content/docs/**/*.zh-Hans.mdx`: 1:1 paired English and Simplified Chinese guides across 6 architectural sections (`Getting Started`, `Data & API`, `Auth & Security`, `Async, Jobs & AI`, `Runtime & Observability`, `Delivery & Utilities`).
- `content/docs/**/meta.json` & `content/docs/**/meta.zh-Hans.json`: sidebar navigation ordering and section separators.
- `source.config.ts`: Fumadocs MDX collections (`includeProcessedMarkdown: true`) and frontmatter configuration.

Always verify public exports, decorator options, and method signatures directly against `../../packages/<package>/src/index.ts` and implementation files. All TypeScript snippets in documentation should follow `@nest-boot/eslint` conventions (ESM `.js` relative imports, `Entity -> Repository -> Service -> Entry` layering, `@nest-boot/graphql` re-exports, and `description` on GraphQL schema elements).

## Machine-Readable & AI Agent Routes

The documentation site exposes every guide as clean `text/markdown; charset=utf-8` alongside the interactive UI:

| Route                                           | Content                                                                              |
| ----------------------------------------------- | ------------------------------------------------------------------------------------ |
| `/llms.txt`                                     | Categorized [`llmstxt.org`](https://llmstxt.org) index linking to clean `.mdx` pages |
| `/llms-full.txt`                                | Complete English documentation corpus concatenated in architectural order            |
| `/docs.mdx`, `/docs/<slug>.mdx`                 | Clean English Markdown for any documentation page                                    |
| `/en/docs/<slug>.mdx`                           | Explicit English locale Markdown endpoint                                            |
| `/zh-Hans/docs.mdx`, `/zh-Hans/docs/<slug>.mdx` | Simplified Chinese Markdown for any documentation page                               |
| `/robots.txt`                                   | Crawler policy and sitemap location                                                  |
| `/sitemap.xml`                                  | Localized documentation URLs                                                         |

## Validation

```bash
pnpm --filter @nest-boot/docs typecheck
pnpm --filter @nest-boot/docs lint
pnpm build:docs
```
