# AGENTS.md

`nest-boot/nest-boot` is the ESM-only pnpm (`10.30.3`) + Turborepo monorepo for `@nest-boot/*` v8 (Node.js `>=24.21.0`, NestJS 12, TypeScript 6). Keep this file as a routing map; load the matching skill under [`.agents/skills/`](.agents/skills/) for detailed patterns.

## Workspace Topology

- `packages/*` — Publishable `@nest-boot/*` packages use `@nest-boot/eslint/library` by default. The ESLint package uses `@nest-boot/eslint/eslint-plugin` and the TSConfig package combines the base and recommended presets.
- `apps/project-manager` — Full-stack reference application. Before working here, read its [AGENTS.md](apps/project-manager/AGENTS.md) for the Nest Boot API, TanStack Start client, product decisions and verification commands.
- `examples/vite` — Standalone Nest Express API with server hot reload and a Node production build.
- `examples/tanstack-start` — Single-process Nest Express + TanStack Start example with `src/app/`, `web/`, and server functions backed by RequestContext.
- `apps/docs` — Bilingual (`en` + `zh-Hans`) Fumadocs + TanStack Start documentation site (`/llms.txt`, `/llms-full.txt`).
- `.agents/skills/*` — Nest Boot skills and the installed [Thread UI skill](https://github.com/xudongcc/thread-ui). Maintain Thread UI upstream and refresh the copy via the skills CLI. Validate with `pnpm skills:check`.

## Core Architectural Invariants

- **Bootstrap**: Import `NestFactory` from `@nestjs/core`. For new Nest Express apps, use `@nest-boot/vite` for development and builds. Export `createApp()` from `src/main.ts` and let the plugin initialize and serve the app.

- **Native ESM & File Budget**: Always include explicit `.js` extensions on relative (`./`, `../`) and `@/` path-alias imports. Keep files within 500 code lines on both client and server. Only `.spec`, `.spec-d`, `.test` and `.test-d` files get 1,000. ESLint excludes blank and comment-only lines.
- **4-Layer Application Boundaries (`src/app/<domain>/`)**: `Entry (controllers, resolvers, processors, schedulers, commands, agents, tools, workflows, steps)` -> `services/` -> `repositories/` -> `Model (entities, dtos, enums, schemas, interfaces, types, connections)`. Pure `utils/` and Mastra AI providers must never inject repositories or MikroORM runtime handles (`EntityManager`, `MikroORM`); delegate persistence to `services/`.
- **Non-Global Singleton-Core Modules & Lifecycle**: Configurable framework modules use `ConfigurableModuleBuilder` (`.setClassMethodName("forRoot").build({})`) backed by a singleton `*CoreModule`. Call root registration methods only in `src/app/app.module.ts` via `.forRoot()` / `.forRootAsync()` and import static `*Module` / `.forFeature(...)` in feature modules. Import static-only modules such as `ConfigModule` directly. Register pre-route HTTP middleware via `MiddlewareManager` in the module `constructor()`, never in `onModuleInit()`. For full-stack apps, compose `nestBoot()` and `tanstackStart()` to serve static files, Nest routes and then Start before Nest’s default 404.
- **Type-Driven Decorators, GraphQL & Logging**: Let TypeScript property types (`!` vs `Opt<T>` vs `T | null`) drive MikroORM `@Property` and GraphQL `@Field` nullability/defaults. Import GraphQL symbols from `@nest-boot/graphql` and describe concrete types, fields, operations and named arguments. Call `describeEnumType` beside static enums, describe each `valuesMap` member, and pass the enum directly to `GraphQLModule.forFeature`. Declare dynamic enums with `createDynamicEnumType` and contribute only `{ type, values }` per feature. Dynamic member descriptions are optional. Import `Logger` from `@nest-boot/logger` (`this.logger.log("message", { ... })`, message first). Pair `@ZodField` with DTOs. Enforce both CASL (`@PreAuthorize` / `authorize`) and PostgreSQL RLS (`mixinWorkspace` / `DatabaseModule` session).
- **JSDoc & Test Layout**: Package sources enforce `eslint-plugin-jsdoc` (`@param`, `@returns`, `@template`, `@throws {ErrorType}` without TS types in tags). Co-locate unit `*.spec.ts` and compile-time `*.spec-d.ts` beside implementations; place cross-module and real-service suites in `test/integration/*.spec.ts` and `test/e2e/*.spec.ts`.

## Verification & Delivery

```bash
# Focused package iteration
pnpm turbo run build typecheck lint --filter=@nest-boot/<pkg> --force && pnpm --filter @nest-boot/<pkg> test

# Repository static & snippet gates (mirrors .github/workflows/verify.yml)
pnpm build:packages --force && pnpm build:apps && pnpm build:examples && pnpm typecheck && pnpm lint && pnpm format:check && pnpm skills:check

# Documentation gates (keep en & zh-Hans pages and meta*.json 1:1 synchronized)
pnpm --filter @nest-boot/docs typecheck && pnpm --filter @nest-boot/docs lint && pnpm build:docs && pnpm --filter @nest-boot/docs test
```

- Use Conventional Commit titles (`commitlint`). Add `.changeset/<slug>.md` for any publishable `packages/*` change (never edit active `changeset-release/*` PRs directly). Run `pnpm skills:readme` after changing skill frontmatter. Follow [SECURITY.md](SECURITY.md) for vulnerability reports and [CONTRIBUTING.md](CONTRIBUTING.md) for full CI details.

## Skill Routing Map

| Domain / Task                                                                                                                     | Skill Entrypoint                                                                       |
| --------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------- |
| Vite setup, app/library scaffolding, 4-layer roles, file splitting, Config/CLI/Health                                             | [nest-boot-module-design](.agents/skills/nest-boot-module-design/SKILL.md)             |
| Project Manager and Nest Boot UI integration with TanStack Router, Apollo, workspace permissions, drafts and retries              | [nest-boot-frontend](.agents/skills/nest-boot-frontend/SKILL.md)                       |
| Thread UI components, Page actions, DataFilter, DataTable, form layout, feedback and shadcn registry items                        | [thread-ui](.agents/skills/thread-ui/SKILL.md)                                         |
| Reproduce and fix defects or review findings, identify invariants, verify regressions before and after the fix                    | [nest-boot-bugfix](.agents/skills/nest-boot-bugfix/SKILL.md)                           |
| Vitest test planning, @nestjs/testing, fast-check, mutation testing, real-service E2E                                             | [nest-boot-testing](.agents/skills/nest-boot-testing/SKILL.md)                         |
| Cross-layer domain, entity, table, GraphQL, queue, i18n, and migration renames                                                    | [nest-boot-domain-renaming](.agents/skills/nest-boot-domain-renaming/SKILL.md)         |
| MikroORM 7.2 entities, `EntityRepository`, transactions, `mixinPosition`, search, pgvector, `@EncryptedProperty`, CLI migrations  | [nest-boot-database](.agents/skills/nest-boot-database/SKILL.md)                       |
| PostgreSQL / PGlite native RLS policies, `DatabaseModule` session variables, `mixinWorkspace` / `mixinTenant` / `mixinSoftDelete` | [nest-boot-row-level-security](.agents/skills/nest-boot-row-level-security/SKILL.md)   |
| Better Auth flows, workspaces/invitations, User/Workspace/System API keys, CASL `buildAbility` & `@PreAuthorize`                  | [nest-boot-auth](.agents/skills/nest-boot-auth/SKILL.md)                               |
| Zod v4 DTO validation (`@ZodField`, `@ZodObject`, `ZodPartialType`/`Pick`/`Omit`/`Intersection`, `toZodSchema`)                   | [nest-boot-validator](.agents/skills/nest-boot-validator/SKILL.md)                     |
| Request and worker translations, shared locales, and dynamic i18next keys                                                         | [nest-boot-i18n](.agents/skills/nest-boot-i18n/SKILL.md)                               |
| Code-first GraphQL schemas, enums, `ConnectionBuilder` pagination/filtering, cost limits, DataLoader `Ref` fields                 | [nest-boot-graphql](.agents/skills/nest-boot-graphql/SKILL.md)                         |
| Workspace-scoped dynamic custom fields, role-gated definitions, transactional `applyValueChanges`, `jsonValue`                    | [nest-boot-custom-field](.agents/skills/nest-boot-custom-field/SKILL.md)               |
| Staged S3 uploads, `FileModule.forFeature`, `mixinWorkspaceFile` / `mixinUserFile`, Markdown sync, signed redirects               | [nest-boot-file](.agents/skills/nest-boot-file/SKILL.md)                               |
| Workspace subscription billing, Stripe & Waffo Pancake drivers, raw-body BullMQ webhooks, atomic `BIGINT` FEFO Credits ledger     | [nest-boot-billing](.agents/skills/nest-boot-billing/SKILL.md)                         |
| BullMQ 6 `@Queue()` / `@Job()` / `@Processor()`, `nb queue start`                                                                 | [nest-boot-queue](.agents/skills/nest-boot-queue/SKILL.md)                             |
| Persisted job history, scoped GraphQL reads, and missing progress                                                                 | [nest-boot-job-history](.agents/skills/nest-boot-job-history/SKILL.md)                 |
| Distributed `@Cron`, `@Interval`, and `@Schedule` tasks and the schedule worker                                                   | [nest-boot-schedule](.agents/skills/nest-boot-schedule/SKILL.md)                       |
| Request-correlated Pino structured logging (`LoggerModule`, transient `INQUIRER` `Logger`, `assign()`, redaction)                 | [nest-boot-logger](.agents/skills/nest-boot-logger/SKILL.md)                           |
| Request-scoped scratch directories (`TemporaryDirectoryModule`, early path capture, automatic cleanup)                            | [nest-boot-temporary-directory](.agents/skills/nest-boot-temporary-directory/SKILL.md) |
| NestJS-native Mastra AI agents, tools, workflows, `@MastraAuthorize`, `handleChatStream`, RLS-backed memory                       | [nest-boot-mastra](.agents/skills/nest-boot-mastra/SKILL.md)                           |
| Bounded-memory Node.js & Web Streams pipelines, backpressure, multipart/HTTP streaming, `AbortSignal` safety                      | [nodejs-streaming](.agents/skills/nodejs-streaming/SKILL.md)                           |
| Contribution ownership, hard vs. soft constraint design, PR/Changeset workflow, `.agents/skills/*` & snippet validation           | [nest-boot-maintainer](.agents/skills/nest-boot-maintainer/SKILL.md)                   |
