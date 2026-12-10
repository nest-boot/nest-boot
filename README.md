# nest-boot

<p align="center">
  <a href="https://github.com/nest-boot/nest-boot" target="_blank"><img src="https://img.shields.io/github/license/nest-boot/nest-boot" alt="License" /></a>
  <a href="https://www.npmjs.com/org/nest-boot" target="_blank"><img src="https://img.shields.io/npm/dm/@nest-boot/common.svg" alt="NPM Downloads" /></a>
  <a href="https://codecov.io/gh/nest-boot/nest-boot" > 
    <img src="https://codecov.io/gh/nest-boot/nest-boot/graph/badge.svg?token=4ELZLKF4JO"/> 
  </a>
</p>

## Version 8

`@nest-boot/*@^8` targets NestJS 12 and is ESM-only. Applications must run on
Node.js 24.21.0 or newer and use an ESM-compatible TypeScript configuration such as
`module: "NodeNext"`. See the [version 8 migration guide](apps/docs/content/docs/migration-v8.mdx)
before upgrading from version 7.

## AI Agent Skills

Official AI Agent Skills for `@nest-boot/*` v8 and Node.js engineering live under [`.agents/skills/`](.agents/skills/) in this repository (superseding the deprecated `nest-boot/skills` repository).

Install all skills into a consuming project's universal `.agents/skills/` directory (recognized by Codex, Antigravity, and compatible coding agents):

```bash
npx skills add https://github.com/nest-boot/nest-boot \
  --agent universal \
  --copy \
  -y
```

Install a specific skill with `--skill <name>`:

```bash
npx skills add https://github.com/nest-boot/nest-boot \
  --skill nest-boot-database \
  --agent universal \
  --copy \
  -y
```

If migrating from the deprecated `nest-boot/skills` repository, remove retired dual-repo skill entries (`nest-boot-skill-maintainer` has been unified into `nest-boot-maintainer`) and reinstall from `nest-boot/nest-boot`:

```bash
npx skills remove nest-boot-skill-maintainer -y
npx skills add https://github.com/nest-boot/nest-boot \
  --agent universal \
  --copy \
  -y
```

<!-- BEGIN GENERATED SKILLS -->

| Skill                                                                          | Description                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| ------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [nest-boot-auth](.agents/skills/nest-boot-auth/)                               | Configure and use authentication, multi-workspace tenancy, three-tier API keys, CASL authorization, and PostgreSQL RLS mixins with @nest-boot/auth in Nest Boot v8. Use when setting up AuthModule.forRoot / forRootAsync, Better Auth OAuth/email flows, User/Admin impersonation, Workspace/WorkspaceMember/WorkspaceInvitation lifecycles, UserApiKey / WorkspaceApiKey / SystemApiKey + SystemAccount credentials, CASL buildAbility / @PreAuthorize / @GuardAuthorize / authorize / can, or mixinWorkspace / @WorkspaceManyToOne tenant boundaries.                                                               |
| [nest-boot-custom-field](.agents/skills/nest-boot-custom-field/)               | Add workspace-scoped dynamic custom fields, role-restricted field definitions, and transactional JSONB value validation to domain entities with @nest-boot/custom-field in Nest Boot v8. Use when registering owners per domain via CustomFieldModule.forFeature([Owner]), composing mixinCustomFields / HasCustomFields and mixinCustomFieldsInput, enforcing readRoles/writeRoles subset and required-field rules, calling CustomFieldService.applyValueChanges inside transactions, or querying customField / customFields jsonValue in GraphQL.                                                                    |
| [nest-boot-database](.agents/skills/nest-boot-database/)                       | Build and maintain NestJS persistence layers with @nest-boot/database, @nest-boot/database-crypt, and MikroORM 7.2 (PostgreSQL and PGlite). Use when configuring DatabaseModule, modeling BaseEntity UUIDv7 entities, MikroORM Ref associations, EntityRepository and @Repository(Entity), fractional ordering (mixinPosition / generatePositions), soft-delete, full-text search (@SearchableProperty), pgvector (VectorType), encrypted columns (@EncryptedProperty), or running nb database migrations and seeders.                                                                                                 |
| [nest-boot-domain-renaming](.agents/skills/nest-boot-domain-renaming/)         | Execute complete, data-safe cross-layer domain, entity, module, or enum renames in Nest Boot v8 and NestJS applications. Use when renaming a domain concept across src/app domain role directories, TypeScript symbols, EntityRepository classes, MikroORM tables/columns/constraints/RLS policies, data-preserving nb database migrations, GraphQL schema/connections/enums, BullMQ queue wire contracts, client GraphQL codegen, i18n locale keys, and tests. For general module layout without renaming, use nest-boot-module-design.                                                                               |
| [nest-boot-file](.agents/skills/nest-boot-file/)                               | Manage database-backed user and workspace files, staged direct-to-S3 uploads, tracked FileReference ownership, JWT-signed download redirects, and Markdown embedded images with @nest-boot/file in Nest Boot v8. Use when configuring FileModule.forRoot / forFeature, calling createTemporaryFileUploads / createWorkspaceFile / createUserFile, streaming server uploads via uploadWorkspaceFile / importWorkspaceFile, maintaining FileReference rows with replaceFileReferences, rewriting Markdown image URLs, or running file and schedule cleanup workers.                                                      |
| [nest-boot-graphql](.agents/skills/nest-boot-graphql/)                         | Design, expose, query, and review GraphQL schemas, resolvers, cursor connections, complexity budgets, and operation logs with @nest-boot/graphql, @nest-boot/graphql-connection, @nest-boot/graphql-rate-limit, and @nest-boot/graphql-logger. Use when configuring GraphQLModule, registering enums, pairing @InputType/@ArgsType with @nest-boot/validator, building snake_case ConnectionBuilder definitions and standalone Count queries, resolving MikroORM Ref fields with DataLoader, or preventing TOO_MANY_REQUESTS query-complexity failures.                                                                |
| [nest-boot-logger](.agents/skills/nest-boot-logger/)                           | Configure and use structured Pino logging with @nest-boot/logger and @nest-boot/request-context in Nest Boot v8 applications. Use when bootstrapping LoggerModule, replacing the default NestJS logger, injecting transient INQUIRER-bound Logger instances, attaching request-scoped structured bindings via logger.assign(), logging Error stacks safely, or protecting credentials and sensitive headers from logs.                                                                                                                                                                                                 |
| [nest-boot-maintainer](.agents/skills/nest-boot-maintainer/)                   | Diagnose reproducible @nest-boot/_ framework bugs, design hard vs. soft constraints across TypeScript types, fail-fast runtime guards, @nest-boot/eslint rules, AGENTS.md, and official docs, and author or maintain .agents/skills/_ AI agent skills in the unified nest-boot/nest-boot repository. Use when investigating @nest-boot/_ regressions or recurring AI agent footguns, deciding whether a convention belongs in ESLint/types/runtime vs. skills/docs, preparing sanitized Issues or PRs with Vitest tests and Changesets, or validating .agents/skills/_, snippets, and README tables.                   |
| [nest-boot-mastra](.agents/skills/nest-boot-mastra/)                           | Build NestJS-native AI agents, tools, workflows, streaming chat endpoints, and RLS-protected MikroORM conversation memory with @nest-boot/mastra in Nest Boot v8. Use when configuring MastraModule, creating BaseAgent / BaseTool / BaseStep / BaseWorkflow providers under @nest-boot/eslint/app, filtering capabilities by CASL permissions with @MastraAuthorize, delegating tool execution to domain Services, streaming AI SDK v7 UI messages (handleChatStream), or persisting working memory and dynamic skills in PostgreSQL.                                                                                 |
| [nest-boot-module-design](.agents/skills/nest-boot-module-design/)             | Design, scaffold, split, or refactor Nest Boot v8 and NestJS 12 application modules, library packages, CLI entrypoints, environment configuration, and test layouts. Use when setting up ESM/tsconfig/ESLint presets, creating a new domain module under src/app, organizing entities/repositories/services/resolvers/controllers/DTOs/enums/utils, splitting oversized files (over 500 lines), configuring ConfigModule/CommandModule/HealthCheckModule, or organizing unit, integration, and E2E Vitest suites. For cross-layer renames across code, GraphQL, and migrations, use nest-boot-domain-renaming instead. |
| [nest-boot-queue](.agents/skills/nest-boot-queue/)                             | Implement background jobs, distributed cron/interval schedulers, and optional persisted job history with @nest-boot/queue, @nest-boot/queue-api, and @nest-boot/schedule (BullMQ 6 + Redis + Zod 4). Use when declaring @Queue() BaseQueue classes with Zod jobSchemas, writing @Processor(QueueClass) BaseProcessor named handlers, decorating @Cron/@Interval/@Schedule schedulers, running nb queue start workers, or exposing @QueueVisible() job status queries in GraphQL.                                                                                                                                       |
| [nest-boot-row-level-security](.agents/skills/nest-boot-row-level-security/)   | Design, migrate, audit, and verify PostgreSQL and PGlite native Row-Level Security (RLS) in Nest Boot v8 with @nest-boot/database, @nest-boot/auth, and MikroORM 7.2. Use when declaring @Entity({ policies }), composing mixinWorkspace / mixinUser / mixinWorkspaceMember / mixinTenant / mixinSoftDelete, configuring fail-closed DatabaseModuleOptions.session, handling app.auth.\* session variables, scoping background queue/CLI forks with RequestContext.run, or testing tenant isolation under restricted database roles.                                                                                   |
| [nest-boot-temporary-directory](.agents/skills/nest-boot-temporary-directory/) | Create and automatically clean up request-scoped temporary directories with @nest-boot/temporary-directory in Nest Boot v8 HTTP, GraphQL, queue, scheduler, and CLI entrypoints. Use when importing TemporaryDirectoryModule, allocating isolated scratch paths with optional namespaces, capturing paths before Multer/Busboy or streaming callbacks run, handling custom RequestContext.run workers, or testing guaranteed cleanup on success and failure.                                                                                                                                                           |
| [nest-boot-validator](.agents/skills/nest-boot-validator/)                     | Validate HTTP and GraphQL DTOs, inputs, args, and mapped types with Zod v4 and @nest-boot/validator in Nest Boot v8. Use when importing ValidatorModule, decorating DTO properties with @ZodField and @ZodObject, distinguishing .optional() / .nullable() / .nullish(), deriving partial/picked/omitted/intersected DTOs (ZodPartialType / ZodPickType / ZodOmitType / ZodIntersectionType) alongside @nest-boot/graphql, extracting schemas via toZodSchema for Mastra tools, or handling ZodValidationException errors.                                                                                             |
| [nodejs-streaming](.agents/skills/nodejs-streaming/)                           | Design, implement, refactor, and test bounded-memory Node.js Streams and Web Streams pipelines in Node.js 24+ services, NestJS/Nest Boot apps, CLIs, and background workers. Use when handling large uploads/downloads, HTTP proxy streams, S3 multipart transfers, fetch duplex requests/responses, archive compression/decompression, subprocess stdio, AI SSE/UI streams, backpressure, retries, byte caps, deadlines, AbortSignal propagation, or diagnosing pseudo-streaming OOM regressions.                                                                                                                     |

<!-- END GENERATED SKILLS -->

## Contributing and security

See [CONTRIBUTING.md](CONTRIBUTING.md) for development, Issue, pull request, and `.agents/skills/` maintenance guidance. Report suspected vulnerabilities privately according to [SECURITY.md](SECURITY.md); do not open a public Issue with sensitive details.
