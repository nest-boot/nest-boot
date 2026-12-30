## 8.7.0

### Minor Changes

- 31b6dbf: Add request-scoped language and timezone helpers for HTTP, commands and workers. Translations honor the scoped language and per-call overrides.
  
  Send an IANA timezone name or a fixed offset such as `+08:00` in `x-timezone` for calendar filters. Missing or invalid zones now use the runtime timezone instead of UTC or a validation error. Existing clients can still send `x-timezone-offset` when the new header is absent. Named zones use the offset at each calendar boundary, including daylight saving transitions.

## 8.6.0

### Minor Changes

- 845529b: Both middleware managers now accept `before` and `after` ordering hints.
  
  HTTP hints apply to all instances of a class. Request-context hints refer to middleware names. Missing targets are ignored, so register any required middleware explicitly. Cycles still throw. When multiple handlers are ready, the earliest registration runs first.

### Patch Changes

- Updated dependencies [845529b]
  - @nest-boot/middleware@8.4.0

## 8.5.0

### Minor Changes

- 341e185: Raise the minimum supported NestJS version to 12.6.0. Applications using NestJS 12.0 through 12.5 should upgrade `@nestjs/common` and `@nestjs/core` together within the NestJS 12 release line.

### Patch Changes

- Updated dependencies [341e185]
  - @nest-boot/middleware@8.3.0

## 8.4.0

### Minor Changes

- 127266b: Scope request-context middleware to each Nest application. Upgrade these packages together. Replace static `RequestContext.registerMiddleware(...)` calls with `use(...)` on the `RequestContextMiddlewareManager` exported by `RequestContextModule`.
  
  Built-in entrypoints provide the application automatically. In standalone workers and tests, pass `moduleRef: app.get(ModuleRef)` to `RequestContext.run` to run application middleware. Detached roots retain the current application and start with fresh request data.

## 8.3.0

### Minor Changes

- 93c4e7d: **Breaking change in v8.** Register middleware instances or functions with `use(handler, { include, exclude, dependencies })`. Upgrade the middleware, request context, i18n and auth packages together.
  
  Replace `apply().forRoutes()` with `use()`. Paths are absolute, including any desired API prefix or URI version. Strings match subtrees. Use `{ path, method }` for an exact route. Replace controller selectors with paths, global exclusions with per-handler `exclude` lists, and ordering hints with explicit prerequisites on the dependent registration. Request context and i18n now cover requests outside the Nest global prefix.

### Patch Changes

- 3edd3ee: **Breaking change in v8.** Upgrade `@nest-boot/command` and `@nest-boot/repl` together. Register `ReplCommand` in `AppModule.providers` and replace the standalone `repl(AppModule)` entry with `nb repl` or `node dist/cli.js repl`. The `repl` function has been removed.
  
  An interactive session shares the CLI's `command` request context until exit. Commands can use `this.context.app` and record a termination signal in `this.context.shutdown.signal`. The CLI owns application shutdown. Updated ESLint guidance and request context documentation reflect this lifecycle.
- Updated dependencies [93c4e7d]
  - @nest-boot/middleware@8.2.0

## 8.2.0

### Minor Changes

- 5045088: Import `NestFactory` from `@nest-boot/common` for HTTP applications, standalone contexts and microservices. Only one bootstrap attempt is allowed per Node.js process, including CLI commands. Start another process after a failure or shutdown.
  
  Install `@nest-boot/repl` and move the `repl` import there from `@nest-boot/request-context`. Each session keeps its request context until exit and closes its Nest application on shutdown.

### Patch Changes

- 0d798eb: Use named wildcard paths for the default middleware routes to avoid Express 5 legacy path warnings.
- Updated dependencies [64f41c8]
  - @nest-boot/middleware@8.1.1

## 8.1.0

### Minor Changes

- 90b8a84: Add instance and static `RequestContext.getOrThrow()`, `RequestContext.delete()`, and `RequestContext.reset()` methods, disallow `undefined` values in `set()` and `getOrSet()` (use `delete()` instead to shadow parent contexts and dependency resolvers), and migrate `@nest-boot/auth` identity clearing from `RequestContext.set(..., null)` to `RequestContext.delete(...)`.
- 495015d: Merge `RequestContext.child()` into `RequestContext.run(callback, contextOrOptions?)` with tri-state `parent` semantics (`undefined` inherits the active context, `null` detaches into a root context, and a `RequestContext` instance sets a custom parent), replace `dependencyResolver` with `moduleRef?: ModuleRef` (preferring local `moduleRef` before falling back to parents), remove the unused `CreateRequestContext` decorator and `MethodArgs` type, roll back `registerMiddleware()` on circular dependencies, and migrate all internal callers, tests, and bilingual docs.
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
- Updated dependencies [6c8703e]
- Updated dependencies [a246b76]
  - @nest-boot/middleware@8.1.0

## 8.0.4 (2026-10-10)

### 🚀 Features

- ⚠️  release Nest Boot v8 ([#413](https://github.com/nest-boot/nest-boot/pull/413))

### ⚠️  Breaking Changes

- release Nest Boot v8  ([#413](https://github.com/nest-boot/nest-boot/pull/413))

### 🧱 Updated Dependencies

- Updated @nest-boot/eslint-config to 8.0.2
- Updated @nest-boot/eslint-plugin to 8.0.1
- Updated @nest-boot/middleware to 8.0.4
- Updated @nest-boot/tsconfig to 8.0.0

### ❤️ Thank You

- Xudong Huang @xudongcc

## 8.0.4-beta.3 (2026-10-10)

### 🚀 Features

- ⚠️  **runtime:** require Node 24.21 and validate packed consumers ([#406](https://github.com/nest-boot/nest-boot/pull/406))

### ⚠️  Breaking Changes

- **runtime:** require Node 24.21 and validate packed consumers  ([#406](https://github.com/nest-boot/nest-boot/pull/406))

### 🧱 Updated Dependencies

- Updated @nest-boot/eslint-config to 8.0.2-beta.4
- Updated @nest-boot/eslint-plugin to 8.0.1-beta.5
- Updated @nest-boot/middleware to 8.0.4-beta.2
- Updated @nest-boot/tsconfig to 8.0.0-beta.5

### ❤️ Thank You

- Xudong Huang @xudongcc

## 8.0.4-beta.2 (2026-10-10)

### 🩹 Fixes

- **deps:** upgrade production dependencies and Nodemailer 10 ([#405](https://github.com/nest-boot/nest-boot/pull/405))

### ❤️ Thank You

- Xudong Huang @xudongcc

## 8.0.4-beta.1 (2026-10-10)

### 🚀 Features

- **eslint-config:** adopt JSDoc and retire TypeDoc ([#404](https://github.com/nest-boot/nest-boot/pull/404))

### 🧱 Updated Dependencies

- Updated @nest-boot/eslint-config to 8.0.2-beta.3
- Updated @nest-boot/eslint-plugin to 8.0.1-beta.4
- Updated @nest-boot/middleware to 8.0.4-beta.1

### ❤️ Thank You

- Xudong Huang @xudongcc

## 8.0.4-beta.0 (2026-10-09)

### 🧱 Updated Dependencies

- Updated @nest-boot/eslint-config to 8.0.2-beta.2
- Updated @nest-boot/eslint-plugin to 8.0.1-beta.3
- Updated @nest-boot/middleware to 8.0.4-beta.0

## 8.0.3-beta.0 (2026-10-09)

### 🧱 Updated Dependencies

- Updated @nest-boot/eslint-config to 8.0.2-beta.1
- Updated @nest-boot/eslint-plugin to 8.0.1-beta.2
- Updated @nest-boot/middleware to 8.0.3-beta.0

## 8.0.2-beta.0 (2026-09-23)

### 🧱 Updated Dependencies

- Updated @nest-boot/eslint-config to 8.0.2-beta.0
- Updated @nest-boot/eslint-plugin to 8.0.1-beta.1
- Updated @nest-boot/middleware to 8.0.2-beta.0

## 8.0.1-beta.0 (2026-09-19)

### 🧱 Updated Dependencies

- Updated @nest-boot/eslint-config to 8.0.1-beta.0
- Updated @nest-boot/eslint-plugin to 8.0.1-beta.0
- Updated @nest-boot/middleware to 8.0.1-beta.0
- Updated @nest-boot/tsconfig to 8.0.0-beta.4

## 8.0.0-beta.6 (2026-09-08)

### 🚀 Features

- ⚠️  **auth:** rebuild authentication and authorization ([#316](https://github.com/nest-boot/nest-boot/pull/316))

### ⚠️  Breaking Changes

- **auth:** rebuild authentication and authorization  ([#316](https://github.com/nest-boot/nest-boot/pull/316))

### 🧱 Updated Dependencies

- Updated @nest-boot/eslint-config to 8.0.0-beta.3
- Updated @nest-boot/eslint-plugin to 8.0.0-beta.3
- Updated @nest-boot/middleware to 8.0.0-beta.3
- Updated @nest-boot/tsconfig to 8.0.0-beta.3

### ❤️ Thank You

- Xudong Huang @xudongcc

## 8.0.0-beta.5 (2026-09-07)

### 🚀 Features

- **request-context:** add header and cookie helpers ([#324](https://github.com/nest-boot/nest-boot/pull/324))

### ❤️ Thank You

- Xudong Huang @xudongcc

## 8.0.0-beta.4 (2026-09-04)

### 🚀 Features

- **request-context:** support token aliases ([#322](https://github.com/nest-boot/nest-boot/pull/322), [#321](https://github.com/nest-boot/nest-boot/issues/321))

### ❤️ Thank You

- Xudong Huang @xudongcc

## 8.0.0-beta.3 (2026-09-01)

### 🚀 Features

- **request-context:** resolve Nest providers from context ([#315](https://github.com/nest-boot/nest-boot/pull/315))

### ❤️ Thank You

- Xudong Huang @xudongcc

## 8.0.0-beta.2 (2026-08-31)

### 🧱 Updated Dependencies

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

- Updated @nest-boot/eslint-config to 8.0.0-beta.1
- Updated @nest-boot/eslint-plugin to 8.0.0-beta.1
- Updated @nest-boot/middleware to 8.0.0-beta.1
- Updated @nest-boot/tsconfig to 8.0.0-beta.1

### ❤️ Thank You

- Xudong Huang @xudongcc

## 7.7.6 (2026-08-31)

### 🧱 Updated Dependencies

- Updated @nest-boot/eslint-config to 7.3.5
- Updated @nest-boot/eslint-plugin to 7.2.5
- Updated @nest-boot/middleware to 7.6.6
- Updated @nest-boot/tsconfig to 7.3.5

## 7.7.5 (2026-08-29)

### 🧱 Updated Dependencies

- Updated @nest-boot/eslint-config to 7.3.4
- Updated @nest-boot/eslint-plugin to 7.2.4
- Updated @nest-boot/middleware to 7.6.5
- Updated @nest-boot/tsconfig to 7.3.4

## 7.7.4 (2026-08-29)

### 🧱 Updated Dependencies

- Updated @nest-boot/eslint-config to 7.3.3
- Updated @nest-boot/eslint-plugin to 7.2.3
- Updated @nest-boot/middleware to 7.6.4
- Updated @nest-boot/tsconfig to 7.3.3

## 7.7.3 (2026-08-28)

### 🧱 Updated Dependencies

- Updated @nest-boot/middleware to 7.6.3

## 7.7.2 (2026-08-28)

### 🧱 Updated Dependencies

- Updated @nest-boot/eslint-config to 7.3.2
- Updated @nest-boot/eslint-plugin to 7.2.2
- Updated @nest-boot/middleware to 7.6.2
- Updated @nest-boot/tsconfig to 7.3.2

## 7.7.1 (2026-08-27)

### 🧱 Updated Dependencies

- Updated @nest-boot/eslint-config to 7.3.1
- Updated @nest-boot/eslint-plugin to 7.2.1
- Updated @nest-boot/middleware to 7.6.1
- Updated @nest-boot/tsconfig to 7.3.1

## 7.7.0 (2026-08-12)

### 🩹 Fixes

- preserve request context lifecycle ([20eb8c3f](https://github.com/nest-boot/nest-boot/commit/20eb8c3f))

### 🧱 Updated Dependencies

- Updated @nest-boot/eslint-config to 7.3.0
- Updated @nest-boot/eslint-plugin to 7.2.0
- Updated @nest-boot/middleware to 7.6.0
- Updated @nest-boot/tsconfig to 7.3.0

### ❤️ Thank You

- Xudong Huang @xudongcc

## 7.6.1 (2026-06-17)

### 🧱 Updated Dependencies

- Updated @nest-boot/eslint-config to 7.2.1
- Updated @nest-boot/eslint-plugin to 7.1.1
- Updated @nest-boot/middleware to 7.5.1
- Updated @nest-boot/tsconfig to 7.2.1

## 7.6.0 (2026-06-17)

### 🧱 Updated Dependencies

- Updated @nest-boot/eslint-config to 7.2.0
- Updated @nest-boot/eslint-plugin to 7.1.0
- Updated @nest-boot/middleware to 7.5.0
- Updated @nest-boot/tsconfig to 7.2.0

## 7.5.0 (2026-06-07)

### 🚀 Features

- add row level security driver ([#236](https://github.com/nest-boot/nest-boot/pull/236))

### 🧱 Updated Dependencies

- Updated @nest-boot/eslint-config to 7.1.0
- Updated @nest-boot/eslint-plugin to 7.0.8
- Updated @nest-boot/middleware to 7.4.0
- Updated @nest-boot/tsconfig to 7.1.0

### ❤️ Thank You

- Xudong Huang @xudongcc

# @nest-boot/request-context

## 7.4.3

### Patch Changes

- 3f42c62: add comprehensive TSDoc coverage and translate comments to English

## 7.4.2

### Patch Changes

- 372cb9e: chore: use defineConfig to configure eslint
- 372cb9e: fix: add typedoc

## 7.4.1

### Patch Changes

- bf35af9: fix: update @nestjs packages to version 11.1.9 across multiple packages

## 7.4.0

### Minor Changes

- 3f503c8: feat: MiddlewareManager 支持全局排除路由

## 7.3.0

### Minor Changes

- cae040a: feat: 添加中间件模块，支持中间件排序。

## 7.2.0

### Minor Changes

- 074c240: feat: 拆分出 auth-rls 和 mikro-orm-request-transaction 模块

## 7.1.0

### Minor Changes

- 562535e: feat: 优化中间件注册

## 7.0.0

### Major Changes

- 14895ac: ESLint 升级到 v9

### Minor Changes

- cf99c26: feat(request-context): 添加 CreateRequestContext 装饰器

### Patch Changes

- 79ef4a8: 移除 @nest-boot/common 依赖
- b5e6548: 重新发布版本
- f9c03c3: 修复 ESLint

## 7.0.0-beta.4

### Patch Changes

- f9c03c3: 修复 ESLint

## 7.0.0-beta.3

### Minor Changes

- cf99c26: feat(request-context): 添加 CreateRequestContext 装饰器

## 7.0.0-beta.2

### Patch Changes

- b5e6548: 重新发布版本

## 7.0.0-beta.1

### Patch Changes

- 79ef4a8: 移除 @nest-boot/common 依赖

## 7.0.0-beta.0

### Major Changes

- 14895ac: ESLint 升级到 v9

### Patch Changes

- Updated dependencies [14895ac]
  - @nest-boot/common@7.0.0-beta.0

## 6.15.1

### Patch Changes

- bcd62cb: fix: Update dependencies across multiple packages to latest versions.
- Updated dependencies [bcd62cb]
  - @nest-boot/common@6.10.2

## 6.15.0

### Minor Changes

- 751a112: 请求上下文添加 getOrSet 方法

## 6.14.0

### Minor Changes

- 7267c10: 日志跟踪请求上下文 ID 和 类型。

## 6.13.1

### Patch Changes

- 5a5cb5d: 修复请求上下文在 GraphQL 订阅下无法正常工作。

## 6.13.0

### Minor Changes

- 87d85de: 支持子请求上下文

## 6.12.1

### Patch Changes

- 9640aaa: 请求完成后移除监听器

## 6.12.0

### Minor Changes

- 715b4db: 请求上下文中间件支持使用依赖控制顺序

## 6.11.0

### Minor Changes

- fc7a9f8: 请求上下文添加 type 字段

## 6.10.2

### Patch Changes

- f7a6b69: 修复在 Express.js 中间件下 RequestContext 的 next() 函数不支持 Promise

## 6.10.1

### Patch Changes

- 8372590: 更新依赖
- Updated dependencies [8372590]
  - @nest-boot/common@6.10.1
