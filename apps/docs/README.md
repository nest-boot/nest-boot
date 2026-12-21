# Nest Boot Documentation Site (`@nest-boot/docs`)

This TanStack Start application uses Fumadocs to serve the bilingual (English and Simplified Chinese) Nest Boot v8 documentation for both human developers and AI coding agents.

## Local Development

Run these commands from the repository root.

```bash
pnpm install
pnpm dev:docs
```

Open `http://localhost:3000`. English pages live under `/en/docs` and Simplified Chinese pages under `/zh-Hans/docs`. The request middleware in `src/start.ts` redirects `/` and unprefixed `/docs` pages according to the browser’s language preferences. Unprefixed Markdown URLs always return English.

## Production

Run `pnpm build:docs` and then `pnpm --filter @nest-boot/docs start` for the Node server. Nitro prerenders both homepages, the localized guides and their WebP previews. Search and Markdown requests use the server. The site uses `NEXT_PUBLIC_SITE_URL`, then `VERCEL_PROJECT_PRODUCTION_URL`, then `https://nest-boot.vercel.app` for absolute links. Use the same settings at build time and runtime.

For Vercel, set the project root to `apps/docs` and use the TanStack Start framework preset. To check its output locally, run `NITRO_PRESET=vercel pnpm build:docs` and inspect `apps/docs/.vercel/output`.

## Documentation Sources

- `content/docs/**/*.mdx` & `content/docs/**/*.zh-Hans.mdx`: Paired English and Simplified Chinese guides across six architectural sections (`Getting Started`, `Data & API`, `Auth & Security`, `Async, Jobs & AI`, `Runtime & Observability`, `Delivery & Utilities`).
- `content/docs/**/meta.json` & `content/docs/**/meta.zh-Hans.json`: sidebar navigation ordering and section separators.
- `src/lib/content.ts`: Fumadocs MDX collections (`includeProcessedMarkdown: true`) and frontmatter configuration.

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
pnpm --filter @nest-boot/docs test
```
