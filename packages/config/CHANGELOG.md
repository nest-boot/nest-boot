# @nest-boot/config

## 8.4.0

### Minor Changes

- efdfd52: Expose `isProduction`, `isDevelopment`, `isTesting` and `isDebug` on the injected service and on `ConfigService`. Empty or unset `NODE_ENV` counts as development. Only `NODE_ENV=testing` enables `isTesting`. The debug flag reads `getBoolean("DEBUG", false)`, so `DEBUG=true`, `DEBUG=TRUE` and `DEBUG=1` all enable it.
- 62f5fd1: Enable `ConfigService.isDebug` only when `DEBUG` parses as true. It defaults to false even outside production. GraphQL uses `!configService.isProduction` for its `debug`, `graphiql` and `introspection` defaults. Applications that used `DEBUG` to change those defaults should set the corresponding module options explicitly.
- 341e185: Raise the minimum supported NestJS version to 12.6.0. Applications using NestJS 12.0 through 12.5 should upgrade `@nestjs/common` and `@nestjs/core` together within the NestJS 12 release line.
- 6d5162f: Read finite numbers and booleans through `getNumber`, `getBoolean`, `getNumberOrThrow` and `getBooleanOrThrow` on ConfigService or the injected instance. Numeric and boolean readers ignore surrounding whitespace. Boolean readers accept `true` and `false` in any letter case, plus `1` and `0`. Missing or invalid settings use the supplied fallback. Without a fallback the optional methods return `undefined` and the required methods throw a `TypeError`.

## 8.3.0

### Minor Changes

- f79ac3f: **Breaking change in v8.** Calls such as `get<string>("APP_URL")` now fail to compile. Remove the type argument when reading environment variables. `ConfigService.get(key)` returns `string | undefined` and `ConfigService.getOrThrow(key)` returns `string`. Convert values such as ports in the caller. Pass defaults as strings, for example `Number(ConfigService.get("PORT", "4000"))`.
- 0501dfe: The package's only direct peer dependency is `@nestjs/common`.
  
  Import the static `ConfigModule` directly to inject `ConfigService`. In every environment the module loads an optional `.env` with Node's `process.loadEnvFile()`. Existing process values take precedence, and `${VAR}` references remain literal. Move any required settings from `.testing.env` into the test process environment or its working directory's `.env`.
  
  Replace `forRoot` and `forRootAsync` calls with the module class. Replace direct construction of `ConfigService` with `ConfigService.instance`. Standalone code can call `ConfigService.get` and `ConfigService.getOrThrow` before bootstrapping Nest. The first access initializes the same singleton used for injection. Move namespaced factories and schema validation into application providers. The package now exports its own `ConfigService` with `get` and `getOrThrow` and drops the utilities re-exported from `@nestjs/config`.

## 8.2.0

### Minor Changes

- e69f217: Standardize root registration for configurable modules and remove redundant registration overrides. Register modules once with `forRoot()` or `forRootAsync(...)` in the application root and import static modules or `forFeature(...)` in feature modules. The app ESLint preset checks direct Nest Boot imports in the root module. ESLint can add `.forRoot()` to an unambiguous inline root import when the method accepts no arguments. Only `src/app/app.module.ts` may call `forRoot()` or `forRootAsync()`.

### Patch Changes

- Updated dependencies [211fa43]
- Updated dependencies [f486f9d]
- Updated dependencies [facfa9d]
- Updated dependencies [b44809d]
- Updated dependencies [07b2bc2]
- Updated dependencies [fbd73f0]
- Updated dependencies [5045088]
  - @nest-boot/common@8.2.0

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

- ddc2b95: Resolve runtime environment configuration via `@nest-boot/config` (`ConfigModule` and required `ConfigService` injection) and normalize pure module option defaults centrally in each package's `MODULE_OPTIONS_TOKEN` provider (keeping runtime ORM/SDK driver and store initialization in `MIKRO_ORM_MODULE_OPTIONS` and `Mastra` factories) so services only inject resolved `ModuleOptions`, and remove `API_KEY_PREFIX` (`@nest-boot/auth`) along with the legacy `getDatabaseConfig` (`@nest-boot/database`), `loadConfigFromEnv` (`@nest-boot/redis`), and `GRAPHQL_COMPLEXITY_MODULE_OPTIONS_TOKEN` (`@nest-boot/graphql-rate-limit`) public exports.
- Updated dependencies [97fad07]
- Updated dependencies [6c8703e]
- Updated dependencies [a246b76]
- Updated dependencies [169da36]
  - @nest-boot/common@8.1.0
