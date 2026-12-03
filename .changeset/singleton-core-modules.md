---
"@nest-boot/auth": minor
"@nest-boot/common": minor
"@nest-boot/config": minor
"@nest-boot/crypt": minor
"@nest-boot/custom-field": minor
"@nest-boot/database": minor
"@nest-boot/eslint": minor
"@nest-boot/graphql": minor
"@nest-boot/graphql-connection": minor
"@nest-boot/graphql-logger": minor
"@nest-boot/graphql-rate-limit": minor
"@nest-boot/hash": minor
"@nest-boot/health-check": minor
"@nest-boot/i18n": minor
"@nest-boot/jwt": minor
"@nest-boot/logger": minor
"@nest-boot/mailer": minor
"@nest-boot/mastra": minor
"@nest-boot/metrics": minor
"@nest-boot/middleware": minor
"@nest-boot/queue": minor
"@nest-boot/queue-api": minor
"@nest-boot/redis": minor
"@nest-boot/request-context": minor
"@nest-boot/schedule": minor
"@nest-boot/storage": minor
"@nest-boot/storage-graphql": minor
"@nest-boot/temporary-directory": minor
"@nest-boot/view": minor
---

Unify Nest Boot modules around non-global singleton core modules, explicit per-module imports, and a new `@nest-boot/config` package:

- Add `ConfigurableModuleBuilder` and `ConditionalModule` to `@nest-boot/common` so `XxxModule.forRoot(options)` / `XxxModule.forRootAsync(options)` configures options at most once per application, direct `XxxModule` imports share the same singleton `XxxCoreModule` providers, and `ConditionalModule.registerWhen()` conditionally mounts self-contained modules via Nest DI without deadlocking asynchronous configuration.
- Remove `@Global()` across all `@nest-boot/*` modules. Framework modules now import their `@nest-boot/*` dependencies internally, `forFeature` / `forFeatureAsync` methods self-import their host module, and application feature modules explicitly import the modules whose providers they inject.
- Add `@nest-boot/config` (`ConfigModule`, `ConfigService`, `registerAs`, and re-exported `@nestjs/config` utilities) with preset `.env` / `.testing.env` loading, variable expansion, caching, `forRoot` / `forRootAsync` overrides, and `forFeature` namespaced configuration factories.
- Add `QueueModule.forRoot` / `QueueModule.forRootAsync` (`QueueModuleOptions`) to `@nest-boot/queue` and resolve `REDIS_URL`, `QUEUE_PREFIX`, and `SCHEDULE_QUEUE_PREFIX` through `ConfigService` in `@nest-boot/queue` and `@nest-boot/schedule`.
- Unify `DatabaseModule.forRootAsync` top-level `driverHint` option to `driver` (matching `DatabaseModule.forRoot` and `@mikro-orm/nestjs`) and preserve it as the runtime driver fallback.
- Move `zod` (`^4.0.0`) from `dependencies` to `peerDependencies` in `@nest-boot/graphql-connection`.
- Update `@nest-boot/eslint` library and application structure rules to enforce `@nest-boot/common`'s `ConfigurableModuleBuilder` and allow root dynamic module definitions under `src/app/modules/*.module.ts`.
