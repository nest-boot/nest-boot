---
name: nest-boot-module-design
description: Design, scaffold, split, or refactor Nest Boot v8 and NestJS 12 application modules, library packages, CLI entrypoints, and environment configuration. Use when setting up a Nest Express app with @nest-boot/vite, configuring ESM/tsconfig/ESLint presets, creating a new domain module under src/app, organizing entities/repositories/services/resolvers/controllers/DTOs/enums/utils, splitting oversized files (over 500 lines), or configuring ConfigModule/CommandModule/HealthCheckModule. For writing or reorganizing Vitest, @nestjs/testing, PGlite, and E2E test suites, use nest-boot-testing; for cross-layer renames across code, GraphQL, and migrations, use nest-boot-domain-renaming.
---

# Nest Boot module design

## Runtime baseline

Check the host's package versions, TypeScript and ESLint presets before scaffolding. Follow the nearest sibling module. For new Nest Express apps, use [Vite with `nestBoot()`](references/v8-usage.md) for development and production builds. Export `createApp()` from `src/main.ts` and return the configured app before initialization. Keep existing build systems unless migrating. Build reusable libraries with `tsc`.

## Domain ownership

- Give each domain a module under `src/app/`. Register shared infrastructure once in `AppModule`. Import static modules where their providers are needed. Use `forFeature` for domain contributions and a typed `useFactory` when root options depend on injected services.
- When a file approaches 500 code lines, look for independently owned behavior such as a form or workflow. Check the effective `max-lines` rule with `pnpm exec eslint --print-config <file>` before splitting. Frontends with their own preset can import `@nest-boot/eslint/max-lines`.
- Keep transport mapping at the entry point. Split oversized services by workflow into `@Injectable()` providers in `services/`. Each owns authorization, transactions and ordinary ORM calls. Put raw SQL and locks on an `EntityRepository<T>` subclass. Keep `utils/*.util.ts` pure.
- Co-locate unit `*.spec.ts` beside implementations, put in-process `TestingModule` and PGlite suites in `test/integration/*.spec.ts`, and put transport or real-service suites in `test/e2e/*.spec.ts`. Load [testing](../nest-boot-testing/SKILL.md) whenever writing or refactoring tests.
- Give every enum member an identical `UPPER_SNAKE_CASE` string value, such as `IN_PROGRESS = "IN_PROGRESS"`.
- Use a runtime class for decorated inputs and a shared domain enum for persisted and public values.
- For a configurable package, let a singleton core own shared state. Use `ConfigurableModuleBuilder` with `.build({})` only when empty options are valid. Register middleware in the module constructor.
- Order HTTP middleware by class and request-context middleware by unique name using `before` and `after`. Import the target modules because missing targets are ignored.

## Fail fast

- Prefer compile-time checks. Use TypeScript to exclude invalid API calls and option combinations. Cover rejected calls in `*.spec-d.ts`.
- Validate resolved configuration once at startup in the owning module. Name the invalid setting and its fix. Test that invalid configuration prevents startup before the first request.
- Check external input, permissions and mutable state when used. Avoid repeating static configuration checks on each request.

## Choose the lifetime of module state

- Share `AppModule` across HTTP and `CommandFactory.run(AppModule)`. Add CLI-only imports through `CommandFactory.run([AppModule, ReplModule])` for `nb repl` and `DatabaseModule.forFeature({ migrations })` for migrations.
- Import `ConfigModule` for injected `ConfigService`. Standalone scripts can use its static getters. Use `isDebug` for diagnostics and `isProduction` for deployment defaults.
- Fix schema metadata at startup. [Contribute enum members](../nest-boot-graphql/references/inputs-enums-and-relations.md) per application with optional descriptions. Check for collisions at schema build time. Register the original resolver unless extra decorators require a subclass before scanning. Inject workspace policy into a fixed guard for request-time decisions.
- Keep loaders and transactions in their own scopes. Close streams and connections when their owner shuts down. For isolation tests, compile two applications with different features in one process. See [testing](../nest-boot-testing/SKILL.md).

## References

- [Application & Library Directory Layout](references/project-structure.md)
- [v8 Runtime, Config, CLI & Infrastructure Modules](references/v8-usage.md)
- [DTOs, Types, Interfaces & Enums](references/types-and-enums.md)
