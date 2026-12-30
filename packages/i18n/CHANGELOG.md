## 8.7.0

### Minor Changes

- 31b6dbf: Add request-scoped language and timezone helpers for HTTP, commands and workers. Translations honor the scoped language and per-call overrides.
  
  Send an IANA timezone name or a fixed offset such as `+08:00` in `x-timezone` for calendar filters. Missing or invalid zones now use the runtime timezone instead of UTC or a validation error. Existing clients can still send `x-timezone-offset` when the new header is absent. Named zones use the offset at each calendar boundary, including daylight saving transitions.

### Patch Changes

- Updated dependencies [31b6dbf]
  - @nest-boot/request-context@8.7.0

## 8.6.1

### Patch Changes

- 845529b: Both middleware managers now accept `before` and `after` ordering hints.
  
  HTTP hints apply to all instances of a class. Request-context hints refer to middleware names. Missing targets are ignored, so register any required middleware explicitly. Cycles still throw. When multiple handlers are ready, the earliest registration runs first.
- Updated dependencies [845529b]
  - @nest-boot/middleware@8.4.0
  - @nest-boot/request-context@8.6.0

## 8.6.0

### Minor Changes

- 341e185: Raise the minimum supported NestJS version to 12.6.0. Applications using NestJS 12.0 through 12.5 should upgrade `@nestjs/common` and `@nestjs/core` together within the NestJS 12 release line.

### Patch Changes

- Updated dependencies [341e185]
  - @nest-boot/middleware@8.3.0
  - @nest-boot/request-context@8.5.0

## 8.5.0

### Minor Changes

- 4c69138: Stop exporting internal `I18nMiddleware` from `@nest-boot/i18n` so the public type declarations no longer reference `express` types. `I18nCoreModule` continues to register request language detection automatically through `MiddlewareManager`.

## 8.4.0

### Minor Changes

- 34a85e5: Require i18next 27 and load JSON from `locales/<language>/<namespace>.json` in the application working directory. Replace raw i18next initialization options with `languages`, `namespaces`, `defaultNamespace` and `fallbackLanguage`. The first language and namespace are used by default. With no configuration, the module loads `locales/en/common.json`. The JSON backend and HTTP middleware are included as runtime dependencies.
  
  Resolve translations through the active request or its Nest application. Outside an application context, `t()` uses the default i18next instance. Use `@InjectI18n()` or `app.get(I18N)` for application-specific translations during startup.

### Patch Changes

- Updated dependencies [127266b]
  - @nest-boot/request-context@8.4.0

## 8.3.0

### Minor Changes

- 93c4e7d: **Breaking change in v8.** Register middleware instances or functions with `use(handler, { include, exclude, dependencies })`. Upgrade the middleware, request context, i18n and auth packages together.
  
  Replace `apply().forRoutes()` with `use()`. Paths are absolute, including any desired API prefix or URI version. Strings match subtrees. Use `{ path, method }` for an exact route. Replace controller selectors with paths, global exclusions with per-handler `exclude` lists, and ordering hints with explicit prerequisites on the dependent registration. Request context and i18n now cover requests outside the Nest global prefix.

### Patch Changes

- Updated dependencies [93c4e7d]
- Updated dependencies [35740db]
- Updated dependencies [3edd3ee]
  - @nest-boot/middleware@8.2.0
  - @nest-boot/request-context@8.3.0
  - @nest-boot/common@8.3.0

## 8.2.0

### Minor Changes

- e69f217: Standardize root registration for configurable modules and remove redundant registration overrides. Register modules once with `forRoot()` or `forRootAsync(...)` in the application root and import static modules or `forFeature(...)` in feature modules. The app ESLint preset checks direct Nest Boot imports in the root module. ESLint can add `.forRoot()` to an unambiguous inline root import when the method accepts no arguments. Only `src/app/app.module.ts` may call `forRoot()` or `forRootAsync()`.

### Patch Changes

- 0d798eb: Use named wildcard paths for the default middleware routes to avoid Express 5 legacy path warnings.
- Updated dependencies [211fa43]
- Updated dependencies [f486f9d]
- Updated dependencies [facfa9d]
- Updated dependencies [b44809d]
- Updated dependencies [64f41c8]
- Updated dependencies [0d798eb]
- Updated dependencies [07b2bc2]
- Updated dependencies [fbd73f0]
- Updated dependencies [5045088]
  - @nest-boot/common@8.2.0
  - @nest-boot/middleware@8.1.1
  - @nest-boot/request-context@8.2.0

## 8.1.0

### Minor Changes

- 4c9ae88: Align dynamic module static configuration methods with the NestJS community guidelines:
  
  - Mark `I18nModule` and `ViewModule` with `@Global()` directly (removing `isGlobal` registration extras and supporting zero-config direct `I18nModule` imports alongside `ViewModule`).
  - Switch global once-per-application infrastructure modules (`CryptModule`, `GraphQLConnectionModule`, `HashModule`, `I18nModule`, `LoggerModule`, `MailerModule`, `RedisModule`, and `ViewModule`) from `register` / `registerAsync` to `forRoot` / `forRootAsync`.
- d902914: Import the module class directly for its default configuration. The TypeScript signature of `forRoot(options)` now requires an options object. To request a dynamic registration with default options explicitly, pass `{}`.
- ddc2b95: Resolve runtime environment configuration via `@nest-boot/config` (`ConfigModule` and required `ConfigService` injection) and normalize pure module option defaults centrally in each package's `MODULE_OPTIONS_TOKEN` provider (keeping runtime ORM/SDK driver and store initialization in `MIKRO_ORM_MODULE_OPTIONS` and `Mastra` factories) so services only inject resolved `ModuleOptions`, and remove `API_KEY_PREFIX` (`@nest-boot/auth`) along with the legacy `getDatabaseConfig` (`@nest-boot/database`), `loadConfigFromEnv` (`@nest-boot/redis`), and `GRAPHQL_COMPLEXITY_MODULE_OPTIONS_TOKEN` (`@nest-boot/graphql-rate-limit`) public exports.
- a246b76: Unify Nest Boot modules around non-global singleton core modules, explicit per-module imports, and a new `@nest-boot/config` package:
  
  - Add `ConfigurableModuleBuilder` and `ConditionalModule` to `@nest-boot/common` so `XxxModule.forRoot(options)` / `XxxModule.forRootAsync(options)` configures options at most once per application, direct `XxxModule` imports share the same singleton `XxxCoreModule` providers, and `ConditionalModule.registerWhen()` conditionally mounts self-contained modules via Nest DI without deadlocking asynchronous configuration.
  - Remove `@Global()` across all `@nest-boot/*` modules. Framework modules now import their `@nest-boot/*` dependencies internally, `forFeature` / `forFeatureAsync` methods self-import their host module, and application feature modules explicitly import the modules whose providers they inject.
  - Add `@nest-boot/config` (`ConfigModule`, `ConfigService`, `registerAs`, and re-exported `@nestjs/config` utilities) with preset `.env` / `.testing.env` loading, variable expansion, caching, `forRoot` / `forRootAsync` overrides, and `forFeature` namespaced configuration factories.
  - Add `QueueModule.forRoot` / `QueueModule.forRootAsync` (`QueueModuleOptions`) to `@nest-boot/queue` and resolve `REDIS_URL`, `QUEUE_PREFIX`, and `SCHEDULE_QUEUE_PREFIX` through `ConfigService` in `@nest-boot/queue` and `@nest-boot/schedule`.
  - Unify `DatabaseModule.forRootAsync` top-level `driverHint` option to `driver` (matching `DatabaseModule.forRoot` and `@mikro-orm/nestjs`) and preserve it as the runtime driver fallback.
  - Move `zod` (`^4.0.0`) from `dependencies` to `peerDependencies` in `@nest-boot/graphql-connection`.
  - Update `@nest-boot/eslint` library and application structure rules to enforce `@nest-boot/common`'s `ConfigurableModuleBuilder` and allow root dynamic module definitions under `src/app/modules/*.module.ts`.

### Patch Changes

- f47d828: Reorganize internal implementations and type declarations under their library role directories while preserving the package entry points.
- 6c8703e: Align library implementations with the shared ESLint preset while preserving package exports. Declare MikroORM reference options explicitly on auth entity relations.
- Updated dependencies [97fad07]
- Updated dependencies [f47d828]
- Updated dependencies [6c8703e]
- Updated dependencies [90b8a84]
- Updated dependencies [495015d]
- Updated dependencies [a246b76]
- Updated dependencies [169da36]
  - @nest-boot/common@8.1.0
  - @nest-boot/request-context@8.1.0
  - @nest-boot/middleware@8.1.0

## 8.0.7 (2026-10-10)

### 🚀 Features

- ⚠️  release Nest Boot v8 ([#413](https://github.com/nest-boot/nest-boot/pull/413))

### ⚠️  Breaking Changes

- release Nest Boot v8  ([#413](https://github.com/nest-boot/nest-boot/pull/413))

### 🧱 Updated Dependencies

- Updated @nest-boot/request-context to 8.0.4
- Updated @nest-boot/eslint-config to 8.0.2
- Updated @nest-boot/eslint-plugin to 8.0.1
- Updated @nest-boot/middleware to 8.0.4
- Updated @nest-boot/tsconfig to 8.0.0

### ❤️ Thank You

- Xudong Huang @xudongcc

## 8.0.7-beta.3 (2026-10-10)

### 🚀 Features

- ⚠️  **runtime:** require Node 24.21 and validate packed consumers ([#406](https://github.com/nest-boot/nest-boot/pull/406))

### ⚠️  Breaking Changes

- **runtime:** require Node 24.21 and validate packed consumers  ([#406](https://github.com/nest-boot/nest-boot/pull/406))

### 🧱 Updated Dependencies

- Updated @nest-boot/request-context to 8.0.4-beta.3
- Updated @nest-boot/eslint-config to 8.0.2-beta.4
- Updated @nest-boot/eslint-plugin to 8.0.1-beta.5
- Updated @nest-boot/middleware to 8.0.4-beta.2
- Updated @nest-boot/tsconfig to 8.0.0-beta.5

### ❤️ Thank You

- Xudong Huang @xudongcc

## 8.0.7-beta.2 (2026-10-10)

### 🩹 Fixes

- **deps:** upgrade production dependencies and Nodemailer 10 ([#405](https://github.com/nest-boot/nest-boot/pull/405))

### 🧱 Updated Dependencies

- Updated @nest-boot/request-context to 8.0.4-beta.2

### ❤️ Thank You

- Xudong Huang @xudongcc

## 8.0.7-beta.1 (2026-10-10)

### 🚀 Features

- **eslint-config:** adopt JSDoc and retire TypeDoc ([#404](https://github.com/nest-boot/nest-boot/pull/404))

### 🧱 Updated Dependencies

- Updated @nest-boot/request-context to 8.0.4-beta.1
- Updated @nest-boot/eslint-config to 8.0.2-beta.3
- Updated @nest-boot/eslint-plugin to 8.0.1-beta.4
- Updated @nest-boot/middleware to 8.0.4-beta.1

### ❤️ Thank You

- Xudong Huang @xudongcc

## 8.0.7-beta.0 (2026-10-09)

### 🧱 Updated Dependencies

- Updated @nest-boot/request-context to 8.0.4-beta.0
- Updated @nest-boot/eslint-config to 8.0.2-beta.2
- Updated @nest-boot/eslint-plugin to 8.0.1-beta.3
- Updated @nest-boot/middleware to 8.0.4-beta.0

## 8.0.6-beta.0 (2026-10-09)

### 🧱 Updated Dependencies

- Updated @nest-boot/request-context to 8.0.3-beta.0
- Updated @nest-boot/eslint-config to 8.0.2-beta.1
- Updated @nest-boot/eslint-plugin to 8.0.1-beta.2
- Updated @nest-boot/middleware to 8.0.3-beta.0

## 8.0.5-beta.0 (2026-09-23)

### 🧱 Updated Dependencies

- Updated @nest-boot/request-context to 8.0.2-beta.0
- Updated @nest-boot/eslint-config to 8.0.2-beta.0
- Updated @nest-boot/eslint-plugin to 8.0.1-beta.1
- Updated @nest-boot/middleware to 8.0.2-beta.0

## 8.0.4-beta.1 (2026-09-23)

### 🩹 Fixes

- **i18n:** use global translations outside request contexts ([#366](https://github.com/nest-boot/nest-boot/pull/366))

### ❤️ Thank You

- Xudong Huang @xudongcc

## 8.0.4-beta.0 (2026-09-19)

### 🧱 Updated Dependencies

- Updated @nest-boot/request-context to 8.0.1-beta.0
- Updated @nest-boot/eslint-config to 8.0.1-beta.0
- Updated @nest-boot/eslint-plugin to 8.0.1-beta.0
- Updated @nest-boot/middleware to 8.0.1-beta.0
- Updated @nest-boot/tsconfig to 8.0.0-beta.4

## 8.0.3-beta.0 (2026-09-08)

### 🚀 Features

- ⚠️  **auth:** rebuild authentication and authorization ([#316](https://github.com/nest-boot/nest-boot/pull/316))

### ⚠️  Breaking Changes

- **auth:** rebuild authentication and authorization  ([#316](https://github.com/nest-boot/nest-boot/pull/316))

### 🧱 Updated Dependencies

- Updated @nest-boot/request-context to 8.0.0-beta.6
- Updated @nest-boot/eslint-config to 8.0.0-beta.3
- Updated @nest-boot/eslint-plugin to 8.0.0-beta.3
- Updated @nest-boot/middleware to 8.0.0-beta.3
- Updated @nest-boot/tsconfig to 8.0.0-beta.3

### ❤️ Thank You

- Xudong Huang @xudongcc

## 8.0.2 (2026-09-07)

### 🧱 Updated Dependencies

- Updated @nest-boot/request-context to 8.0.0-beta.5

## 8.0.1 (2026-09-04)

### 🧱 Updated Dependencies

- Updated @nest-boot/request-context to 8.0.0-beta.4

# 8.0.0 (2026-09-01)

### 🚀 Features

- ⚠️  migrate to NestJS 12 and ESM ([#312](https://github.com/nest-boot/nest-boot/issues/312))

### ⚠️  Breaking Changes

- migrate to NestJS 12 and ESM  ([#312](https://github.com/nest-boot/nest-boot/issues/312))

### 🧱 Updated Dependencies

- Updated @nest-boot/request-context to 8.0.0-beta.3

### ❤️ Thank You

- Xudong Huang @xudongcc

## 8.0.0-beta.2 (2026-08-31)

### 🧱 Updated Dependencies

- Updated @nest-boot/request-context to 8.0.0-beta.2
- Updated @nest-boot/eslint-config to 8.0.0-beta.2
- Updated @nest-boot/eslint-plugin to 8.0.0-beta.2
- Updated @nest-boot/middleware to 8.0.0-beta.2
- Updated @nest-boot/tsconfig to 8.0.0-beta.2

## 8.0.0-beta.1 (2026-08-31)

### 🚀 Features

- ⚠️  migrate to NestJS 12 and ESM ([#312](https://github.com/nest-boot/nest-boot/issues/312))

### ⚠️  Breaking Changes

- migrate to NestJS 12 and ESM  ([#312](https://github.com/nest-boot/nest-boot/issues/312))

### 🧱 Updated Dependencies

- Updated @nest-boot/request-context to 8.0.0-beta.1
- Updated @nest-boot/eslint-config to 8.0.0-beta.1
- Updated @nest-boot/eslint-plugin to 8.0.0-beta.1
- Updated @nest-boot/middleware to 8.0.0-beta.1
- Updated @nest-boot/tsconfig to 8.0.0-beta.1

### ❤️ Thank You

- Xudong Huang @xudongcc

## 7.3.6 (2026-08-31)

### 🧱 Updated Dependencies

- Updated @nest-boot/request-context to 7.7.6
- Updated @nest-boot/eslint-config to 7.3.5
- Updated @nest-boot/eslint-plugin to 7.2.5
- Updated @nest-boot/tsconfig to 7.3.5

## 7.3.5 (2026-08-29)

### 🧱 Updated Dependencies

- Updated @nest-boot/request-context to 7.7.5
- Updated @nest-boot/eslint-config to 7.3.4
- Updated @nest-boot/eslint-plugin to 7.2.4
- Updated @nest-boot/tsconfig to 7.3.4

## 7.3.4 (2026-08-29)

### 🧱 Updated Dependencies

- Updated @nest-boot/request-context to 7.7.4
- Updated @nest-boot/eslint-config to 7.3.3
- Updated @nest-boot/eslint-plugin to 7.2.3
- Updated @nest-boot/tsconfig to 7.3.3

## 7.3.3 (2026-08-28)

### 🧱 Updated Dependencies

- Updated @nest-boot/request-context to 7.7.3

## 7.3.2 (2026-08-28)

### 🧱 Updated Dependencies

- Updated @nest-boot/request-context to 7.7.2
- Updated @nest-boot/eslint-config to 7.3.2
- Updated @nest-boot/eslint-plugin to 7.2.2
- Updated @nest-boot/tsconfig to 7.3.2

## 7.3.1 (2026-08-27)

### 🧱 Updated Dependencies

- Updated @nest-boot/request-context to 7.7.1
- Updated @nest-boot/eslint-config to 7.3.1
- Updated @nest-boot/eslint-plugin to 7.2.1
- Updated @nest-boot/tsconfig to 7.3.1

## 7.3.0 (2026-08-12)

### 🧱 Updated Dependencies

- Updated @nest-boot/request-context to 7.7.0
- Updated @nest-boot/eslint-config to 7.3.0
- Updated @nest-boot/eslint-plugin to 7.2.0
- Updated @nest-boot/tsconfig to 7.3.0

## 7.2.1 (2026-06-17)

### 🧱 Updated Dependencies

- Updated @nest-boot/request-context to 7.6.1
- Updated @nest-boot/eslint-config to 7.2.1
- Updated @nest-boot/eslint-plugin to 7.1.1
- Updated @nest-boot/tsconfig to 7.2.1

## 7.2.0 (2026-06-17)

### 🧱 Updated Dependencies

- Updated @nest-boot/request-context to 7.6.0
- Updated @nest-boot/eslint-config to 7.2.0
- Updated @nest-boot/eslint-plugin to 7.1.0
- Updated @nest-boot/tsconfig to 7.2.0

## 7.1.0 (2026-06-07)

### 🚀 Features

- add row level security driver ([#236](https://github.com/nest-boot/nest-boot/pull/236))

### 🧱 Updated Dependencies

- Updated @nest-boot/request-context to 7.5.0
- Updated @nest-boot/eslint-config to 7.1.0
- Updated @nest-boot/eslint-plugin to 7.0.8
- Updated @nest-boot/tsconfig to 7.1.0

### ❤️ Thank You

- Xudong Huang @xudongcc

# @nest-boot/i18n

## 7.0.3

### Patch Changes

- 3f42c62: add comprehensive TSDoc coverage and translate comments to English
- Updated dependencies [3f42c62]
  - @nest-boot/request-context@7.4.3

## 7.0.2

### Patch Changes

- 372cb9e: chore: use defineConfig to configure eslint
- 372cb9e: fix: add typedoc
- Updated dependencies [372cb9e]
- Updated dependencies [372cb9e]
  - @nest-boot/request-context@7.4.2

## 7.0.1

### Patch Changes

- bf35af9: fix: update @nestjs packages to version 11.1.9 across multiple packages
- Updated dependencies [bf35af9]
  - @nest-boot/request-context@7.4.1

## 7.0.0

### Major Changes

- 14895ac: ESLint 升级到 v9

### Patch Changes

- 79ef4a8: 移除 @nest-boot/common 依赖
- b5e6548: 重新发布版本
- f9c03c3: 修复 ESLint
- 7385d41: 修复对等依赖错误
- Updated dependencies [cf99c26]
- Updated dependencies [79ef4a8]
- Updated dependencies [b5e6548]
- Updated dependencies [f9c03c3]
- Updated dependencies [14895ac]
  - @nest-boot/request-context@7.0.0

## 7.0.0-beta.4

### Patch Changes

- f9c03c3: 修复 ESLint
- Updated dependencies [f9c03c3]
  - @nest-boot/request-context@7.0.0-beta.4

## 7.0.0-beta.3

### Patch Changes

- b5e6548: 重新发布版本
- Updated dependencies [b5e6548]
  - @nest-boot/request-context@7.0.0-beta.2

## 7.0.0-beta.2

### Patch Changes

- 79ef4a8: 移除 @nest-boot/common 依赖
- Updated dependencies [79ef4a8]
  - @nest-boot/request-context@7.0.0-beta.1

## 7.0.0-beta.1

### Patch Changes

- 7385d41: 修复对等依赖错误

## 7.0.0-beta.0

### Major Changes

- 14895ac: ESLint 升级到 v9

### Patch Changes

- Updated dependencies [14895ac]
  - @nest-boot/request-context@7.0.0-beta.0
  - @nest-boot/common@7.0.0-beta.0

## 6.10.2

### Patch Changes

- bcd62cb: fix: Update dependencies across multiple packages to latest versions.
- Updated dependencies [bcd62cb]
  - @nest-boot/request-context@6.15.1
  - @nest-boot/common@6.10.2

## 6.10.1

### Patch Changes

- 8372590: 更新依赖
- Updated dependencies [8372590]
  - @nest-boot/request-context@6.10.1
  - @nest-boot/common@6.10.1
