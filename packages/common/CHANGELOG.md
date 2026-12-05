# @nest-boot/common

## 8.1.0

### Minor Changes

- a246b76: Unify Nest Boot modules around non-global singleton core modules, explicit per-module imports, and a new `@nest-boot/config` package:
  
  - Add `ConfigurableModuleBuilder` and `ConditionalModule` to `@nest-boot/common` so `XxxModule.forRoot(options)` / `XxxModule.forRootAsync(options)` configures options at most once per application, direct `XxxModule` imports share the same singleton `XxxCoreModule` providers, and `ConditionalModule.registerWhen()` conditionally mounts self-contained modules via Nest DI without deadlocking asynchronous configuration.
  - Remove `@Global()` across all `@nest-boot/*` modules. Framework modules now import their `@nest-boot/*` dependencies internally, `forFeature` / `forFeatureAsync` methods self-import their host module, and application feature modules explicitly import the modules whose providers they inject.
  - Add `@nest-boot/config` (`ConfigModule`, `ConfigService`, `registerAs`, and re-exported `@nestjs/config` utilities) with preset `.env` / `.testing.env` loading, variable expansion, caching, `forRoot` / `forRootAsync` overrides, and `forFeature` namespaced configuration factories.
  - Add `QueueModule.forRoot` / `QueueModule.forRootAsync` (`QueueModuleOptions`) to `@nest-boot/queue` and resolve `REDIS_URL`, `QUEUE_PREFIX`, and `SCHEDULE_QUEUE_PREFIX` through `ConfigService` in `@nest-boot/queue` and `@nest-boot/schedule`.
  - Unify `DatabaseModule.forRootAsync` top-level `driverHint` option to `driver` (matching `DatabaseModule.forRoot` and `@mikro-orm/nestjs`) and preserve it as the runtime driver fallback.
  - Move `zod` (`^4.0.0`) from `dependencies` to `peerDependencies` in `@nest-boot/graphql-connection`.
  - Update `@nest-boot/eslint` library and application structure rules to enforce `@nest-boot/common`'s `ConfigurableModuleBuilder` and allow root dynamic module definitions under `src/app/modules/*.module.ts`.

### Patch Changes

- 97fad07: Migrate `@nest-boot/health-check`, `@nest-boot/metrics`, and `@nest-boot/mastra` HTTP endpoints to dynamic controllers powered by `@nest-boot/common`, and support zero-config module imports across global infrastructure modules:
  
  - `@nest-boot/health-check`: Replace `HealthCheckMiddleware` and the `@nest-boot/middleware` dependency with a `VERSION_NEUTRAL` dynamic `HealthCheckController` defaulting to `path: "/health"` and `decorators: [Public()]`, and add `HealthCheckModule.forRoot` / `forRootAsync` while preserving direct `HealthCheckModule` imports.
  - `@nest-boot/metrics`: Switch `MetricsModule` to `forRoot` / `forRootAsync` (preserving direct `MetricsModule` imports) and convert `MetricsController` to a `VERSION_NEUTRAL` dynamic controller supporting `path` (default `"/metrics"`) and `decorators` (default `[]`, without `@Public()`).
  - `@nest-boot/mastra`: Default `MastraModule` to headless mode (`server` disabled unless `server: true` or `server: { ... }` is configured), replace the `RouterModule` metadata binding with `createDynamicController`, rename the top-level `api` option (`MastraApiOptions` / `normalizeMastraApiOptions` / `resolveMastraApiPrefix` / `DEFAULT_MASTRA_API_PREFIX`) to `server` (`MastraServerOptions` / `normalizeMastraServerOptions` / `resolveMastraServerPrefix` / `DEFAULT_MASTRA_SERVER_PREFIX`), add `server.decorators` defaulting to `[Can("manage", Mastra)]`, and mark `MastraController` `VERSION_NEUTRAL`.
  - `@nest-boot/jwt`: Support zero-config direct `JwtModule` imports using `APP_URL` as the default issuer, `CryptService` signing key encryption, and the default public `/.well-known/jwks.json` controller. Deployments that previously used a different `AUTH_URL` as the issuer can set `JwtModule.forRoot({ issuer })` to that value before upgrading to keep existing tokens valid.
  - `@nest-boot/common`: Support `enabled?: boolean` on `DynamicControllerOptions` to skip mounting disabled dynamic controllers, generate a per-container runtime controller subclass during module initialization so base/caller metadata and concurrent applications remain isolated, and raise minimum `@nestjs/common` / `@nestjs/core` peer dependencies across the updated packages to `^12.6.0`.
- 6c8703e: Align library implementations with the shared ESLint preset while preserving package exports. Declare MikroORM reference options explicitly on auth entity relations.
- 169da36: Move `Public` and `IS_PUBLIC_KEY` into a new `@nest-boot/common` package (while re-exporting them from `@nest-boot/auth` for backwards compatibility) alongside `createDynamicController` and `withDynamicController`, and add a standalone `@nest-boot/jwt` module backed by `jose` with mandatory database-backed signing key rotation and a JWKS controller defaulting `jwks.decorators` to `[Public()]`.
