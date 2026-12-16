---
name: nest-boot-module-design
description: Design, scaffold, split, or refactor Nest Boot v8 and NestJS 12 application modules, library packages, CLI entrypoints, environment configuration, and test layouts. Use when setting up ESM/tsconfig/ESLint presets, creating a new domain module under src/app, organizing entities/repositories/services/resolvers/controllers/DTOs/enums/utils, splitting oversized files (over 500 lines), configuring ConfigModule/CommandModule/HealthCheckModule, or organizing unit, integration, and E2E Vitest suites. For cross-layer renames across code, GraphQL, and migrations, use nest-boot-domain-renaming instead.
---

# Nest Boot v8 Module & Application Design

Build and refactor Nest Boot v8 modules around explicit domain ownership, non-global singleton module imports, and the structural boundaries enforced by `@nest-boot/eslint`.

## Runtime Baseline

Verify the host project's `package.json`, `tsconfig.json`, and `eslint.config.*` first:

- **Runtime**: Node.js `>=24.21.0`, native ESM (`"type": "module"`, `.js` relative/alias imports), TypeScript `^6.0.0`, NestJS `^12.0.0`, Express `^5.3.0`, Vitest `^5.1.1`.
- **TSConfig presets**: `@nest-boot/tsconfig/app.json` + `app.build.json` for applications (`@/*` mapped to `src/*`); `@nest-boot/tsconfig/library.json` + `library.build.json` for publishable packages.
- **ESLint presets**: `@nest-boot/eslint/app` for applications, `@nest-boot/eslint/library` for packages, `@nest-boot/eslint/base` for generic TypeScript workspaces.

Application and library controllers, resolvers, processors, schedulers, commands and Mastra providers call the owning service for persistence. Both ESLint presets check direct ORM handles and repository imports, including repositories exported by another package.

## Core Architectural Principles

1. **Direct singleton module imports (no `@Global()` wrapper modules).**
   Import the static `ConfigModule` where a provider injects `ConfigService`. Standalone scripts can read the same configuration through `ConfigService.get` and `ConfigService.getOrThrow`. Use `forRoot()` or `forRootAsync(...)` for configurable modules listed in `AppModule.imports`. Keep root registration calls in `src/app/app.module.ts`. Extract complex options into a typed factory and pass it to `useFactory`. Feature modules import the static module or call `forFeature(...)` to access the providers they use. Dependencies imported by other modules need no duplicate registration.

2. **Strict four-layer dependency direction (`Entry -> Service -> Repository -> Entity/DTO`).**
   - **Entries** (`controllers/`, `resolvers/`, `processors/`, `commands/`, `schedulers/`) handle transport, CLI, or background triggers and delegate to Services. Entries never import `*Repository`, `EntityManager`, or `ConnectionManager` directly.
   - **Services** (`services/`) own domain policies, CASL authorization (`@PreAuthorize`, `authorize`), and transaction boundaries (`em.transactional`). Services never import Entries.
   - **Repositories** (`repositories/`) are single-entity persistence collaborators (`@Repository(Entity) class XRepository extends EntityRepository<X>`). Register them in `providers` and export only the repositories other modules need. Do not re-export `DatabaseModule`.
   - **Models** (`entities/`, `dtos/`, `enums/`, `schemas/`) hold persistence/contract definitions and never import Repositories, Services, or Entries.

3. **One primary declaration per file and first-principles splitting under the 500-line limit.**
   `@nest-boot/eslint` enforces `max-lines: 500` on source files (`1000` on test/fixture files, excluding blanks and comments) and at most one class or one exported utility function per file. When a Service approaches 500 lines, split along cohesive sub-domain responsibilities (for example `IssueService`, `IssueOrderService`, `IssueLifecycleService`, `IssueRelationService`) and sink raw SQL / recursive CTEs into the entity's `EntityRepository`—never dump database-touching procedural scripts into `utils/` just to game line counts. Keep `utils/*.util.ts` strictly pure and stateless.

4. **Explicit imports without barrel files in applications.**
   `index.ts` files are forbidden under `src/app/**` (`check-file/no-index`). Use relative imports (`./...`, `../...`) within the same domain module, and `@/app/<domain>/.../<file>.js` across domains (and from `src/app/app.module.ts`). Avoid runtime import cycles across domains (`import type` is safe).

5. **Constructor DI parameter naming.**
   Match injected constructor parameter names to camelCase of the class name, using the standard short aliases enforced by `nest-boot/dependency-injection-parameter-name`: `em: EntityManager`, `orm: MikroORM`, `cm: ConnectionManager`.

6. **Unified `AppModule` across HTTP, CLI, and REPL.**
   `src/cli.ts` runs `await CommandFactory.run(AppModule)` via `@nest-boot/command` (`nb <command>`), sharing identical `ConfigModule`, entity discovery, queue registration, and `RequestContext` middlewares with `src/main.ts`. Import `HealthCheckModule.forRoot()` to expose the health indicators registered by infrastructure modules.

## Choose the lifetime of module state

Nest Boot allows one bootstrap attempt per process through `NestFactory` from `@nest-boot/common`. HTTP and CLI entry points can use the same `AppModule` in separate processes. Register `ReplCommand` from `@nest-boot/repl` as a provider for `nb repl`. Restart the process after a failed bootstrap or `app.close()`. Code-first metadata can outlive the Nest container.

- **Schema fixed at startup.** For an owner enum, collect the owners contributed by modules actually registered through `forFeature`, deduplicate repeated registrations, and reject distinct names that map to the same GraphQL member. Before schema generation, call `registerEnumType` once with the final values and member descriptions. Fields must refer to the same enum object. This needs no per-container schema copy or teardown counter. See the [GraphQL enum guide](../nest-boot-graphql/references/inputs-enums-and-relations.md).
- **Resolver registration.** Register the original resolver class by default. If one registration needs additional class decorators, decorate a subclass before Nest scans it. When only authorization policy varies, a fixed guard can inject the policy and evaluate it for the current request.
- **Runtime state.** One app can serve many requests, workspaces and database connections. Keep permission decisions, loaders and transactions in their respective scopes. The component owning a stream or connection still closes it on shutdown.

Use Nest testing modules for isolated DI graphs. Use fresh Node processes to test different process-wide schemas or full bootstrap attempts.

## Test Organization

`@nest-boot/eslint` (`nest-boot/test-layout`) enforces test boundaries and naming (`*.spec.ts` for runtime tests, `*.spec-d.ts` for compile-time type tests; `*.test.*` and `*.e2e-spec.*` are disallowed):

- **Unit tests (`unit` Vitest project)**: Colocated beside the implementation in `src/` (`foo.service.spec.ts`, or topic-split `foo.service.<topic>.spec.ts` with a single `kebab-case` segment), mocking infrastructure collaborators.
- **Integration tests (`integration` Vitest project)**: Placed under `test/integration/*.spec.ts` for multi-component or module-wiring verification without external services.
- **End-to-end tests (`e2e` Vitest project)**: Placed under `test/e2e/*.spec.ts` for full Nest modules, HTTP/GraphQL/CLI entrypoints, and real PostgreSQL, Redis, S3, or SMTP services. Tests inside `src/database/**` are prohibited.

## References

- [Application & Library Directory Layout](references/project-structure.md) — Exact `@nest-boot/eslint/app` and `@nest-boot/eslint/library` role directories, file suffixes, and module wiring examples.
- [v8 Runtime, Config, CLI & Infrastructure Modules](references/v8-usage.md) — `tsconfig`, `eslint.config.mjs`, `ConfigModule`, `CommandFactory` (`nb`), and health checks.
- [DTOs, Types, Interfaces & Enums](references/types-and-enums.md) — Runtime classes vs compile-time types, `@nest-boot/validator` Zod DTOs, and `enums/*.enum.ts` rules.
