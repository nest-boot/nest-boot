## 8.4.0

### Minor Changes

- cc297ab: Use the Nest `HttpException.errorCode` as GraphQL `extensions.code` when supplied. Exceptions without a custom code keep the HTTP status name. Structured validation errors keep `BAD_USER_INPUT` and their field details.

## 8.3.0

### Minor Changes

- f7f07b1: Add `createDynamicEnumType()` to register a GraphQL string enum once and replace its members and descriptions before each schema build. Custom fields and saved views now reflect the current feature registrations, including removed resources. Saved view input validation uses the current members for each scope.

### Patch Changes

- Updated dependencies [35740db]
  - @nest-boot/common@8.3.0

## 8.2.1

### Patch Changes

- f79ac3f: **Breaking change in v8.** Calls such as `get<string>("APP_URL")` now fail to compile. Remove the type argument when reading environment variables. `ConfigService.get(key)` returns `string | undefined` and `ConfigService.getOrThrow(key)` returns `string`. Convert values such as ports in the caller. Pass defaults as strings, for example `Number(ConfigService.get("PORT", "4000"))`.
- Updated dependencies [f79ac3f]
- Updated dependencies [9573a7d]
- Updated dependencies [0501dfe]
  - @nest-boot/config@8.3.0
  - @nest-boot/common@8.2.1

## 8.2.0

### Minor Changes

- af39c37: Use `createDynamicResolver(BaseResolver, decorators)` to apply class decorators during resolver registration. It returns the base resolver when the decorators array is empty and rejects class replacements.
- b44809d: Register managed file owners through `UserFileModule.forFeature([Owner])` or `WorkspaceFileModule.forFeature([Owner])`. Import each scope's module to expose its services and GraphQL operations. Configure the redirect controller and temporary upload resolver as synchronous options on `FileModule.forRoot` or `forRootAsync`. Add `createDynamicController` and `createDynamicResolver` for applying route and decorator options during module registration. A bare module import leaves signed downloads disabled until a root registration mounts the redirect controller.
- 8ce7fb7: Add `GraphQLDate` for `YYYY-MM-DD` calendar dates and export `calendarDateSchema` for validating the same format outside GraphQL.
- 60b0183: Register singleton `GraphQLSchemaTransformer` providers to extend a schema from feature modules. The framework awaits each transform in Nest discovery order before invoking the application’s `transformSchema`. Fields can prepare arguments before their final resolver.
  
  GraphQL now always enables `sortSchema` and `transformAutoSchemaFile`. Remove both keys from module options. Code-first applications writing an SDL file run their transforms once for the file and once for the executable schema, before sorting each.
- 3f71adf: Allow calling `forRoot()` without options on the GraphQL, GraphQL logger, GraphQL rate limit, Mastra, and validator modules. Omitting the argument uses the same defaults as `forRoot({})`.
- 07b2bc2: Register job queries with `JobHistoryModule.forRoot()` or `forRootAsync()`. Set resolver decorators on the registration options. Feature modules can import `JobHistoryModule` for job services.
  
  Remove `withDynamicController` and `withDynamicResolver`. Use `createDynamicController` or `createDynamicResolver` when declaring controllers and providers.
- e69f217: Standardize root registration for configurable modules and remove redundant registration overrides. Register modules once with `forRoot()` or `forRootAsync(...)` in the application root and import static modules or `forFeature(...)` in feature modules. The app ESLint preset checks direct Nest Boot imports in the root module. ESLint can add `.forRoot()` to an unambiguous inline root import when the method accepts no arguments. Only `src/app/app.module.ts` may call `forRoot()` or `forRootAsync()`.

### Patch Changes

- facfa9d: Register HTTP endpoints with `createDynamicController(Base, decorators?, name?)` and Nest's `Controller` decorator. Controller decorators cannot replace the class. `MastraController` is now abstract. Register the HTTP endpoints through `MastraServerModule.forRoot()` or `forRootAsync()`.
  
  Use the `*ModuleExtrasOptions` types for synchronous registration options in Auth, File, Health Check, JWT, Mastra Server, Metrics, and Job History.
  
  Reuse the configured JWKS path in global prefix exclusions. `JwtService.jwksPath` has been removed.
  
  The `setExtras()` transform can access the options host as its third argument. File shares its download path through this host.
- 3c9d9e2: Rename the internal field cost hook to `setFieldCostReservationHandler` and update the rate-limit plugin to use it.
- 2924dea: Type field transform arguments as shallowly read-only. Return a new argument object when changing field values so downstream cost accounting sees the change.
- Updated dependencies [211fa43]
- Updated dependencies [f486f9d]
- Updated dependencies [facfa9d]
- Updated dependencies [b44809d]
- Updated dependencies [07b2bc2]
- Updated dependencies [fbd73f0]
- Updated dependencies [e69f217]
- Updated dependencies [5045088]
  - @nest-boot/common@8.2.0
  - @nest-boot/config@8.2.0

## 8.1.0

### Minor Changes

- 5c2a6bf: Connection queries require exactly one of `first` or `last`, with a page size from 1 to 100. Use `after` with `first` or `before` with `last`. This also applies to Auth and job connections.
  
  Generated Connections provide a default complexity callback for queries and nested fields. The rate limiter reserves one point per requested edge and charges it per resolved edge, including for cursor-only selections. It also prices normalized filters. Invalid pagination reports `BAD_USER_INPUT` on the executed field.
  
  With Nest Boot's `GraphQLModule`, its `Query`, `Mutation`, `ResolveField`, and `Field` decorators use a return type's static `complexity` as a field default, including on Connection subclasses. Explicit field costs take precedence. Set field complexity explicitly for custom Connections that supply their own pagination cost.
  
  The `connectionComplexity` export has been removed from `@nest-boot/graphql-rate-limit`. Use the generated `Connection.complexity` or provide a field-level `complexity` callback for custom pagination.
  
  Complexity callbacks receive `resolved.result` during settlement. The Nest Boot GraphQL decorators and `defineComplexity` infer the result using the same rule as NestJS's `@Field` default value.
  
  The shared ESLint config enables `nest-boot/graphql-no-direct-nestjs-import`. Import public GraphQL APIs from `@nest-boot/graphql` to use the field decorators that register default complexity.
- 53075d1: Add container-isolated dynamic GraphQL resolver helpers (`createDynamicResolver` and `withDynamicResolver`) to `@nest-boot/graphql` and adopt them across GraphQL extension modules:
  
  - `@nest-boot/graphql`: Export `createDynamicResolver`, `withDynamicResolver`, `DynamicResolver`, `DynamicResolverOptions`, and `DynamicResolverFactoryOptions` to configure resolver class `decorators` dynamically per Nest container without mutating shared base classes, handle in-memory schema defaults in Nest `preview: true` mode, and raise minimum `@nestjs/common` / `@nestjs/core` (`^12.6.0`) and `@nestjs/graphql` / `@nestjs/apollo` (`^14.2.0`) peer dependencies across the updated packages.
  - `@nest-boot/file`: Configure the temporary upload resolver with `FileModule.forRoot({ graphql: { decorators } })` or `forRootAsync`.
  - `@nest-boot/queue-api`: Add `QueueApiModule.forRoot` / `forRootAsync` (preserving direct `QueueApiModule` imports) backed by `createDynamicResolver` with `decorators` options for `JobResolver`.
- ec31b0c: Export `GraphQLBadUserInputError`, `GraphQLForbiddenError`, and `GraphQLUnauthenticatedError` for common GraphQL error codes. Export `GraphQLTooManyRequestsError` for rate-limit rejections that return HTTP 429 in Apollo Server.
- 043a007: Default to `path: "/graphql"` and `useGlobalPrefix: true`, delegating route prefixing to the official NestJS GraphQL driver. Applications with the `api` global prefix continue to serve `/api/graphql`; applications without a global prefix now serve `/graphql`.
  
  To preserve the previous fixed endpoint, explicitly configure `{ path: "/api/graphql", useGlobalPrefix: false }`. Both defaults remain overridable in synchronous and asynchronous registration.
- 79d781a: Add 10 points by default to the result cost of each root GraphQL mutation field. Set `mutationComplexity` on `@Mutation` to customize that field's base cost, including zero. Explicit complexity and return type defaults price the result, with selected child fields providing the fallback.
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

- 3f52d8a: Add the `@/*` path alias (`${configDir}/src/*`) to `@nest-boot/tsconfig/app.json`, resolve configured TypeScript `paths` aliases during `nb` source execution in `@nest-boot/command`, and preserve reflected `@Field()` complexity defaults when merged with untyped `@ResolveField()` handlers in `@nestjs/graphql` 14.2+.
- f47d828: Reorganize internal implementations and type declarations under their library role directories while preserving the package entry points.
- 6c8703e: Align library implementations with the shared ESLint preset while preserving package exports. Declare MikroORM reference options explicitly on auth entity relations.
- Updated dependencies [97fad07]
- Updated dependencies [6c8703e]
- Updated dependencies [ddc2b95]
- Updated dependencies [a246b76]
- Updated dependencies [169da36]
  - @nest-boot/common@8.1.0
  - @nest-boot/config@8.1.0

## 8.0.4 (2026-10-10)

### 🚀 Features

- ⚠️  release Nest Boot v8 ([#413](https://github.com/nest-boot/nest-boot/pull/413))

### ⚠️  Breaking Changes

- release Nest Boot v8  ([#413](https://github.com/nest-boot/nest-boot/pull/413))

### 🧱 Updated Dependencies

- Updated @nest-boot/eslint-config to 8.0.2
- Updated @nest-boot/eslint-plugin to 8.0.1
- Updated @nest-boot/validator to 8.0.7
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
- Updated @nest-boot/validator to 8.0.7-beta.2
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
- Updated @nest-boot/validator to 8.0.7-beta.1

### ❤️ Thank You

- Xudong Huang @xudongcc

## 8.0.4-beta.0 (2026-10-09)

### 🧱 Updated Dependencies

- Updated @nest-boot/eslint-config to 8.0.2-beta.2
- Updated @nest-boot/eslint-plugin to 8.0.1-beta.3
- Updated @nest-boot/validator to 8.0.7-beta.0

## 8.0.3-beta.0 (2026-10-09)

### 🚀 Features

- ⚠️  **staged-upload:** rename GraphQL adapter package and module ([#399](https://github.com/nest-boot/nest-boot/pull/399))
- refresh example client and normalize date filters ([#375](https://github.com/nest-boot/nest-boot/pull/375))

### ⚠️  Breaking Changes

- **staged-upload:** rename GraphQL adapter package and module  ([#399](https://github.com/nest-boot/nest-boot/pull/399))

### 🧱 Updated Dependencies

- Updated @nest-boot/eslint-config to 8.0.2-beta.1
- Updated @nest-boot/eslint-plugin to 8.0.1-beta.2
- Updated @nest-boot/validator to 8.0.6-beta.0

### ❤️ Thank You

- Xudong Huang @xudongcc

## 8.0.2-beta.0 (2026-09-23)

### 🧱 Updated Dependencies

- Updated @nest-boot/eslint-config to 8.0.2-beta.0
- Updated @nest-boot/eslint-plugin to 8.0.1-beta.1
- Updated @nest-boot/validator to 8.0.5-beta.0

## 8.0.1-beta.0 (2026-09-19)

### 🚀 Features

- ⚠️  **auth:** unify auth entities, services and GraphQL APIs ([#331](https://github.com/nest-boot/nest-boot/pull/331))

### ⚠️  Breaking Changes

- **auth:** unify auth entities, services and GraphQL APIs  ([#331](https://github.com/nest-boot/nest-boot/pull/331))

### 🧱 Updated Dependencies

- Updated @nest-boot/eslint-config to 8.0.1-beta.0
- Updated @nest-boot/eslint-plugin to 8.0.1-beta.0
- Updated @nest-boot/validator to 8.0.4-beta.0
- Updated @nest-boot/tsconfig to 8.0.0-beta.4

### ❤️ Thank You

- Xudong Huang @xudongcc

## 8.0.0-beta.4 (2026-09-17)

### 🚀 Features

- ⚠️  **validator:** rebuild validation with Zod ([#333](https://github.com/nest-boot/nest-boot/pull/333))
- ⚠️  **mikro-orm:** adopt native RLS and remove the custom RLS package ([#329](https://github.com/nest-boot/nest-boot/pull/329))

### ⚠️  Breaking Changes

- **validator:** rebuild validation with Zod  ([#333](https://github.com/nest-boot/nest-boot/pull/333))
- **mikro-orm:** adopt native RLS and remove the custom RLS package  ([#329](https://github.com/nest-boot/nest-boot/pull/329))

### 🧱 Updated Dependencies

- Updated @nest-boot/validator to 8.0.3-beta.1

### ❤️ Thank You

- Xudong Huang @xudongcc

## 8.0.0-beta.3 (2026-09-08)

### 🚀 Features

- ⚠️  **auth:** rebuild authentication and authorization ([#316](https://github.com/nest-boot/nest-boot/pull/316))
- **storage:** add object storage and staged upload modules ([#314](https://github.com/nest-boot/nest-boot/pull/314))

### ⚠️  Breaking Changes

- **auth:** rebuild authentication and authorization  ([#316](https://github.com/nest-boot/nest-boot/pull/316))

### 🧱 Updated Dependencies

- Updated @nest-boot/eslint-config to 8.0.0-beta.3
- Updated @nest-boot/eslint-plugin to 8.0.0-beta.3
- Updated @nest-boot/tsconfig to 8.0.0-beta.3

### ❤️ Thank You

- Xudong Huang @xudongcc

## 8.0.0-beta.2 (2026-08-31)

### 🧱 Updated Dependencies

- Updated @nest-boot/eslint-config to 8.0.0-beta.2
- Updated @nest-boot/eslint-plugin to 8.0.0-beta.2
- Updated @nest-boot/tsconfig to 8.0.0-beta.2

## 8.0.0-beta.1 (2026-08-31)

### 🚀 Features

- ⚠️  migrate to NestJS 12 and ESM ([#312](https://github.com/nest-boot/nest-boot/issues/312))

### ⚠️  Breaking Changes

- migrate to NestJS 12 and ESM  ([#312](https://github.com/nest-boot/nest-boot/issues/312))

### 🧱 Updated Dependencies

- Updated @nest-boot/eslint-config to 8.0.0-beta.1
- Updated @nest-boot/eslint-plugin to 8.0.0-beta.1
- Updated @nest-boot/tsconfig to 8.0.0-beta.1

### ❤️ Thank You

- Xudong Huang @xudongcc

## 7.3.5 (2026-08-31)

### 🧱 Updated Dependencies

- Updated @nest-boot/eslint-config to 7.3.5
- Updated @nest-boot/eslint-plugin to 7.2.5
- Updated @nest-boot/tsconfig to 7.3.5

## 7.3.4 (2026-08-29)

### 🩹 Fixes

- **graphql-rate-limit:** honor complexity options ([#304](https://github.com/nest-boot/nest-boot/pull/304), [#279](https://github.com/nest-boot/nest-boot/issues/279))

### 🧱 Updated Dependencies

- Updated @nest-boot/eslint-config to 7.3.4
- Updated @nest-boot/eslint-plugin to 7.2.4
- Updated @nest-boot/tsconfig to 7.3.4

### ❤️ Thank You

- Xudong Huang @xudongcc

## 7.3.3 (2026-08-29)

### 🧱 Updated Dependencies

- Updated @nest-boot/eslint-config to 7.3.3
- Updated @nest-boot/eslint-plugin to 7.2.3
- Updated @nest-boot/tsconfig to 7.3.3

## 7.3.2 (2026-08-28)

### 🚀 Features

- **config:** use URL-only environment connections ([8b50be63](https://github.com/nest-boot/nest-boot/commit/8b50be63))

### 🧱 Updated Dependencies

- Updated @nest-boot/eslint-config to 7.3.2
- Updated @nest-boot/eslint-plugin to 7.2.2
- Updated @nest-boot/tsconfig to 7.3.2

### ❤️ Thank You

- Xudong Huang @xudongcc

## 7.3.1 (2026-08-27)

### 🚀 Features

- **graphql-rate-limit:** support pluggable drivers ([#278](https://github.com/nest-boot/nest-boot/pull/278))

### 🧱 Updated Dependencies

- Updated @nest-boot/eslint-config to 7.3.1
- Updated @nest-boot/eslint-plugin to 7.2.1
- Updated @nest-boot/tsconfig to 7.3.1

### ❤️ Thank You

- Xudong Huang @xudongcc

## 7.3.0 (2026-08-12)

### 🧱 Updated Dependencies

- Updated @nest-boot/eslint-config to 7.3.0
- Updated @nest-boot/eslint-plugin to 7.2.0
- Updated @nest-boot/tsconfig to 7.3.0

## 7.2.1 (2026-06-17)

### 🩹 Fixes

- update filter query schema dependency ([#275](https://github.com/nest-boot/nest-boot/pull/275))

### 🧱 Updated Dependencies

- Updated @nest-boot/eslint-config to 7.2.1
- Updated @nest-boot/eslint-plugin to 7.1.1
- Updated @nest-boot/tsconfig to 7.2.1

### ❤️ Thank You

- Xudong Huang @xudongcc

## 7.2.0 (2026-06-17)

### 🚀 Features

- support fulltext field mapping in graphql connection ([#274](https://github.com/nest-boot/nest-boot/pull/274))

### 🧱 Updated Dependencies

- Updated @nest-boot/eslint-config to 7.2.0
- Updated @nest-boot/eslint-plugin to 7.1.0
- Updated @nest-boot/tsconfig to 7.2.0

### ❤️ Thank You

- Xudong Huang @xudongcc

## 7.1.5 (2026-06-07)

### 🧱 Updated Dependencies

- Updated @nest-boot/eslint-config to 7.1.0
- Updated @nest-boot/eslint-plugin to 7.0.8
- Updated @nest-boot/tsconfig to 7.1.0

# @nest-boot/graphql

## 7.1.4

### Patch Changes

- d6f7c46: Document `ArgsType` explicit names and avoid depending on the internal `ClassType` enum export.

## 7.1.3

### Patch Changes

- 3f42c62: add comprehensive TSDoc coverage and translate comments to English

## 7.1.2

### Patch Changes

- 372cb9e: chore: use defineConfig to configure eslint
- 372cb9e: fix: add typedoc

## 7.1.1

### Patch Changes

- bf35af9: fix: update @nestjs packages to version 11.1.9 across multiple packages
- 795f20d: fix: update @apollo/server to version 5.2.0

## 7.1.0

### Minor Changes

- 4e8cd0e: feat: ConnectionBuilder 构建结果携带实体名称作为前缀

## 7.0.0

### Major Changes

- 14895ac: ESLint 升级到 v9

### Minor Changes

- 34591c8: feat: 拆分 graphql 模块的 logger 和 rate limit 功能为独立模块
- eec2ebc: feat: GraphQL 模块支持直接导入

### Patch Changes

- 49659ef: fix: 移除 database 和 health-check 模块并格式化代码
- 20f3262: fix: 重构 eslint-plugin 和移除 queue 模块
- 79ef4a8: 移除 @nest-boot/common 依赖
- b5e6548: 重新发布版本
- f9c03c3: 修复 ESLint
- aeedd1c: fix: 修复 GraphQL 模块缺少 Logger 提供者

## 7.0.0-beta.7

### Patch Changes

- f9c03c3: 修复 ESLint

## 7.0.0-beta.6

### Patch Changes

- 20f3262: fix: 重构 eslint-plugin 和移除 queue 模块

## 7.0.0-beta.5

### Minor Changes

- 34591c8: feat: 拆分 graphql 模块的 logger 和 rate limit 功能为独立模块

### Patch Changes

- aeedd1c: fix: 修复 GraphQL 模块缺少 Logger 提供者

## 7.0.0-beta.4

### Minor Changes

- eec2ebc: feat: GraphQL 模块支持直接导入

## 7.0.0-beta.3

### Patch Changes

- 49659ef: fix: 移除 database 和 health-check 模块并格式化代码

## 7.0.0-beta.2

### Patch Changes

- b5e6548: 重新发布版本
- Updated dependencies [b5e6548]
  - @nest-boot/database@7.0.0-beta.2

## 7.0.0-beta.1

### Patch Changes

- 79ef4a8: 移除 @nest-boot/common 依赖
- Updated dependencies [79ef4a8]
  - @nest-boot/database@7.0.0-beta.1

## 7.0.0-beta.0

### Major Changes

- 14895ac: ESLint 升级到 v9

### Patch Changes

- Updated dependencies [14895ac]
  - @nest-boot/database@7.0.0-beta.0
  - @nest-boot/common@7.0.0-beta.0

## 6.10.3

### Patch Changes

- bcd62cb: fix: Update dependencies across multiple packages to latest versions.
- Updated dependencies [bcd62cb]
  - @nest-boot/database@6.17.1
  - @nest-boot/common@6.10.2

## 6.10.2

### Patch Changes

- 6daa4a6: 优化请求错误日志和精简生产环境下响应错误信息内容
- Updated dependencies [6daa4a6]
- Updated dependencies [6daa4a6]
  - @nest-boot/database@6.13.0

## 6.10.1

### Patch Changes

- 8372590: 更新依赖
- Updated dependencies [8372590]
- Updated dependencies [8372590]
  - @nest-boot/database@6.11.0
  - @nest-boot/common@6.10.1
