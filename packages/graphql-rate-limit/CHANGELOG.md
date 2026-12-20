## 8.3.0

### Minor Changes

- 341e185: Align minimum peer versions across Nest Boot packages. Where declared, the new minimums are MikroORM 7.2.13 (core, decorators and SQL), Express 5.3.0, GraphQL.js 17.1.0, ioredis 5.3.2 and Zod 4.2.0. The NestJS adapter for MikroORM keeps its own version range.
- 250a3c1: Upgrade these packages together. Replace `complexity`, `maxComplexity` and `defaultComplexity` with `cost`, `maxCost` and `defaultCost`. Use numeric `@ObjectType` and `@Field` costs. Resolver decorators accept a fixed price or a function of the effective arguments returning only the invocation cost. Replace subtree estimators with `listSize` for list cardinality. Remove static class pricing, the standalone complexity decorator and directive, and raw pricing extensions.
  
  Root mutations add 10 points per field. Connections and counts automatically price search and filters. Each connection reserves its requested rows once and measures the original edges on resolution, even for page-info-only selections. An explicit field cost overrides the resolver price independently of row and child costs.
- e8b7ab7: Replace `ResolverDecoratorHost` and its request hook types with Yoga plugins for operations and Nest interceptors for resolvers. Register plugins as singletons. The schema builder now applies field costs even when using `GraphQLSchemaFactory.create()` directly.
  
  Upgrade both packages together. GraphQL shares prepared arguments between resolvers and the rate limiter for estimation and settlement.
  
  Stop pending field work after cancellation or completion and reject subscriptions that finish building their context after shutdown starts. The limiter settles each event after regular application plugins process its result. Explicit resolver errors retain their public message and code even with a private cause. Subscription source errors preserve Nest HTTP exception codes.
- e8b7ab7: Serve queries, mutations and subscriptions with GraphQL Yoga on the same Express endpoint. Yoga's SSE stream limits read-ahead when a client stalls. Remove Apollo Server, its Express adapter and server-side `graphql-sse`. Browser clients can continue using `graphql-sse` in distinct connection mode.
  
  Replace Apollo plugin callbacks with Yoga hooks in `plugins` or singleton `@Plugin()` providers. Use `onExecute` for queries and mutations and `onSubscribe` for subscriptions. The rate limiter passes the GraphQL context directly to `getId({ req })`. Each accepted event has its own reservation and settlement. The logger hashes the document once per operation.
  
  Use Yoga's built-in GraphiQL editor with GET for SSE subscriptions. The editor targets the current page by default. Replace `graphiql.url` with `graphiql.endpoint` and migrate the former `headers` object to `defaultHeaders: JSON.stringify(headers)` for editable defaults or `additionalHeaders: headers` for fixed headers.
  
  Let Yoga parse requests, create the context after validation, negotiate response formats and set HTTP statuses. Clients using `application/json` should check `errors` on HTTP 200. A mutation may already have executed when the server returns HTTP 406. SSE clients should handle non-2xx responses during setup. Yoga's default CORS policy allows credentials from any origin. For cookie-based authentication, restrict origins and enforce CSRF protection before requests reach Yoga.
  
  Preserve field paths and source locations when Yoga masks unexpected failures. Nest HTTP exceptions use the status name from `getStatus()` as the GraphQL code. Move custom domain codes to `GraphQLError.extensions.code` in resolvers or exception filters. Yoga no longer receives a status inferred from a GraphQL error code. Set `extensions.http.status` for an explicit override. Nest HTTP exceptions still supply their status before execution.
  
  Replace `GraphQLUnauthenticatedError` and `GraphQLForbiddenError` with Nest's `UnauthorizedException` and `ForbiddenException`. Clients should expect `UNAUTHORIZED` in place of `UNAUTHENTICATED`.
  
  Replace `GraphQLBadUserInputError` and `GraphQLTooManyRequestsError` with `GraphQLError` from `graphql`. Set `extensions.code` to `BAD_USER_INPUT` for invalid field input. For a rate-limit rejection, set `extensions.code` to `TOO_MANY_REQUESTS` and `extensions.http.status` to `429`.
- dd003ce: Use Nest Boot’s code-first schema builder with GraphQL Yoga and GraphQL.js 17 on Express 5. Install `graphql@^17.1.0` and Express 5. Field transforms now read `info.variableValues.coerced`. Configure the endpoint and plugins with `GraphQLModuleOptions` in `GraphQLModule.forRoot()` or `forRootAsync()`. Supply explicit return type functions for queries, mutations, and subscriptions. Each build applies schema transforms once for both Yoga and the optional SDL output. Applications can drop `@nestjs/graphql` and `@nestjs/apollo`. Register enum definitions and extra schema roots with `GraphQLModule.forFeature({ enums, types })`. Remove `include`, `autoTransformHttpErrors` and `preserveHttpStatusForExecutionErrors` from GraphQL module options. Invalid variables return HTTP 400. Nest HTTP exceptions are mapped automatically. GraphQL Yoga now honors an explicit `extensions.http.status` on resolver errors. Other resolver errors continue to use HTTP 200. Use Yoga result hooks to customize responses. Discovery covers all modules in the current Nest application, including Yoga plugins. Review module imports and registered providers to control resolver exposure. Schema builds leave caller-provided scalar mappings unchanged. Auth registers only the catalogs needed by enabled features. Defaults preserve the identity of object-valued enum members. The executable schema now maps unhandled resolver errors. Remove imports and registrations of the deleted `GraphQLExceptionFilter`. Root operations keep application filters. For nested `@ResolveField()` handlers, opt into `"guards"`, `"interceptors"` and `"filters"` with `fieldResolverEnhancers` (default `[]`). The filter setting applies to request-scoped provider failures too. Singleton fields without enhancers or parameter decorators skip Nest context creation.
  
  Subscriptions automatically use server-sent events on the GraphQL endpoint. Request-scoped and transient resolvers share one instance per subscription across the handler, filter and resolve callbacks. Cancellation stops pending field resolution across asynchronous argument preparation and charges. Each operation or event uses a single rate-limit identity for all charges and refunds. Subscriptions returning a single object inherit its default cost unless the field overrides it. Remove the `subscriptions` option and replace WebSocket clients with `graphql-sse` in its default distinct connection mode. With `GraphQLRateLimitModule` enabled, each subscription event reports its own charge and remaining balance in `extensions.cost`. Queries, mutations and subscription events refund unused points on success and retain successful debits on execution errors. Nest Boot validates up to 10,000 recursive selections per operation by default. Override `maxRecursiveSelections` in GraphQL module options. The rate limiter retains a separate cap on field analysis. Call function-valued object fields with their original receiver, arguments, context and resolve info. Calculate operation costs directly from GraphQL execution selections. Merge overlapping fields by response key and reserve the largest complete selection across concrete interface and union implementations. Prepare selected arguments asynchronously after the initial cost check. Reserve once per operation or accepted event. Give each resolver its own copy of mutable prepared inputs and use the original snapshot for pricing. Wait for earlier Yoga `onExecute` hooks to accept a query or mutation before reserving points. Preparation failures stop the operation before any writes. Field transforms receive `fieldNodes` and `variableValues` in their info argument. Remove the internal `setFieldCostReservationHandler` and `PREPARED_ARGS_EXTENSION` exports. Move field middleware logic to `@ResolveField()` handlers. Remove `@UseFieldMiddleware()`, field `middleware` options and `buildSchemaOptions.fieldMiddleware`. The `debug`, `graphiql` and `introspection` options each default to `!configService.isProduction`. Setting `DEBUG` no longer changes error visibility, editor access or schema introspection. Each explicit option overrides only its own default. Duplicate enum registrations must use the same object identities for member values. Errors in `resolve` affect one event. A failed event source sends a final GraphQL error and completes the stream.
  
  Honor application field resolvers and Yoga plugin responses consistently with and without subscriptions. Map getter and context failures through the same GraphQL error handling. Cap each operation or subscription event at its reservation. Refund unused points on success and log underestimated costs without charging extra. Report the points charged in `actualQueryCost`. If pricing or a refund fails during settlement, keep the reservation and preserve the result and subscription. Isolate mutable field arguments and run the limiter after application plugins. Isolate prepared arguments by concrete field and the full ordered selection so aliases that share fragments are priced and resolved consistently. Hide internal pricing and serialization errors when debug mode is disabled.
  
  Custom GraphQL rate limit drivers must replace `update(input)` with `adjust(input)` and add `input.points` to the available balance. The sign convention is reversed. Negative values reserve points and positive values refund them. The built-in memory and Redis drivers require no configuration changes.
- 341e185: Raise the minimum supported NestJS version to 12.6.0. Applications using NestJS 12.0 through 12.5 should upgrade `@nestjs/common` and `@nestjs/core` together within the NestJS 12 release line.

### Patch Changes

- 250a3c1: Require non-negative safe integers for GraphQL costs, reservations and refunds. Validate numeric rate limit settings at startup. The Redis driver rounds existing fractional balances down on their next adjustment to match the whole points previously reported.
- 250a3c1: Validate list ownership at startup and charge renamed fields using their source properties. Preserve the reservation for unmeasurable iterables and retain introspection costs when refunding an operation.
- e8b7ab7: Prepare selected arguments before running any query or mutation resolver on the Yoga endpoint, even without rate limiting. Refresh them for each accepted subscription event. Invalid saved view IDs and invalid criteria during expansion now reject the entire operation with HTTP 400 and `BAD_USER_INPUT` before any write or reservation.
- 250a3c1: Check list sizing against decorator return types with `ListSizeFor<T>` and validate the final schema at startup. An object with explicit `listSize` requires non-empty `sizedFields`. Direct lists omit it. The rate limiter rejects negative slicing arguments before execution and only uses object type costs to price list elements.
- Updated dependencies [341e185]
- Updated dependencies [62f5fd1]
- Updated dependencies [e8b7ab7]
- Updated dependencies [250a3c1]
- Updated dependencies [e8b7ab7]
- Updated dependencies [e8b7ab7]
- Updated dependencies [e8b7ab7]
- Updated dependencies [e8b7ab7]
- Updated dependencies [dd003ce]
- Updated dependencies [dd003ce]
- Updated dependencies [250a3c1]
- Updated dependencies [e8b7ab7]
- Updated dependencies [dd003ce]
- Updated dependencies [e8b7ab7]
- Updated dependencies [250a3c1]
  - @nest-boot/graphql@8.5.0

## 8.2.1

### Patch Changes

- 0501dfe: Remove the unused direct dependency on `@nest-boot/config` from `@nest-boot/graphql-rate-limit`. Remove the unused `dotenv` development dependency and the duplicate development declaration for `dataloader` from `@nest-boot/database`.
- Updated dependencies [f79ac3f]
- Updated dependencies [9573a7d]
  - @nest-boot/graphql@8.2.1
  - @nest-boot/common@8.2.1

## 8.2.0

### Minor Changes

- 3f71adf: Allow calling `forRoot()` without options on the GraphQL, GraphQL logger, GraphQL rate limit, Mastra, and validator modules. Omitting the argument uses the same defaults as `forRoot({})`.
- e69f217: Standardize root registration for configurable modules and remove redundant registration overrides. Register modules once with `forRoot()` or `forRootAsync(...)` in the application root and import static modules or `forFeature(...)` in feature modules. The app ESLint preset checks direct Nest Boot imports in the root module. ESLint can add `.forRoot()` to an unambiguous inline root import when the method accepts no arguments. Only `src/app/app.module.ts` may call `forRoot()` or `forRootAsync()`.

### Patch Changes

- 3c9d9e2: Rename the internal field cost hook to `setFieldCostReservationHandler` and update the rate-limit plugin to use it.
- 4ac79ab: Reserve additional query cost before a field resolver runs when a schema transformer changes its arguments. Settle the actual cost using the effective arguments. This also applies to nested fields and merged root mutations.
- Updated dependencies [211fa43]
- Updated dependencies [f486f9d]
- Updated dependencies [facfa9d]
- Updated dependencies [af39c37]
- Updated dependencies [3c9d9e2]
- Updated dependencies [b44809d]
- Updated dependencies [8ce7fb7]
- Updated dependencies [2924dea]
- Updated dependencies [60b0183]
- Updated dependencies [3f71adf]
- Updated dependencies [07b2bc2]
- Updated dependencies [fbd73f0]
- Updated dependencies [e69f217]
- Updated dependencies [5045088]
  - @nest-boot/common@8.2.0
  - @nest-boot/graphql@8.2.0
  - @nest-boot/config@8.2.0

## 8.1.0

### Minor Changes

- 5c2a6bf: Connection queries require exactly one of `first` or `last`, with a page size from 1 to 100. Use `after` with `first` or `before` with `last`. This also applies to Auth and job connections.
  
  Generated Connections provide a default complexity callback for queries and nested fields. The rate limiter reserves one point per requested edge and charges it per resolved edge, including for cursor-only selections. It also prices normalized filters. Invalid pagination reports `BAD_USER_INPUT` on the executed field.
  
  With Nest Boot's `GraphQLModule`, its `Query`, `Mutation`, `ResolveField`, and `Field` decorators use a return type's static `complexity` as a field default, including on Connection subclasses. Explicit field costs take precedence. Set field complexity explicitly for custom Connections that supply their own pagination cost.
  
  The `connectionComplexity` export has been removed from `@nest-boot/graphql-rate-limit`. Use the generated `Connection.complexity` or provide a field-level `complexity` callback for custom pagination.
  
  Complexity callbacks receive `resolved.result` during settlement. The Nest Boot GraphQL decorators and `defineComplexity` infer the result using the same rule as NestJS's `@Field` default value.
  
  The shared ESLint config enables `nest-boot/graphql-no-direct-nestjs-import`. Import public GraphQL APIs from `@nest-boot/graphql` to use the field decorators that register default complexity.
- 79d781a: Add 10 points by default to the result cost of each root GraphQL mutation field. Set `mutationComplexity` on `@Mutation` to customize that field's base cost, including zero. Explicit complexity and return type defaults price the result, with selected child fields providing the fallback.
- caadcfd: Install `graphql-query-complexity` v2 as a runtime dependency of the rate limiter. Applications that installed it solely for rate limiting can remove their direct dependency. The rate limiter requires GraphQL.js 16.6 or later within the v16 line.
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

- ea37e1d: Increase the default GraphQL rate-limit bucket capacity to 2,000 points and the restore rate to 100 points per second. Requests whose estimated cost equals the configured maximum can use the available bucket balance.
- ec31b0c: Return HTTP 429 with the GraphQL error code `TOO_MANY_REQUESTS` when an operation reaches the complexity limit or a client has insufficient points.
- c5635f8: Exclude `__typename` from GraphQL request complexity, including when `defaultComplexity` is nonzero. This applies to aliases and to selections at any depth in queries and mutations.
- c60029b: Defer unresolved operations and invalid operation variables to Apollo Server before complexity points are reserved, preserving `BAD_USER_INPUT` and HTTP 400 responses.
- f47d828: Reorganize internal implementations and type declarations under their library role directories while preserving the package entry points.
- 6c8703e: Align library implementations with the shared ESLint preset while preserving package exports. Declare MikroORM reference options explicitly on auth entity relations.
- Updated dependencies [3f52d8a]
- Updated dependencies [5c2a6bf]
- Updated dependencies [97fad07]
- Updated dependencies [53075d1]
- Updated dependencies [ec31b0c]
- Updated dependencies [043a007]
- Updated dependencies [79d781a]
- Updated dependencies [f47d828]
- Updated dependencies [6c8703e]
- Updated dependencies [ddc2b95]
- Updated dependencies [a246b76]
- Updated dependencies [169da36]
  - @nest-boot/graphql@8.1.0
  - @nest-boot/common@8.1.0
  - @nest-boot/config@8.1.0

## 8.0.8 (2026-10-10)

### 🚀 Features

- ⚠️  release Nest Boot v8 ([#413](https://github.com/nest-boot/nest-boot/pull/413))

### ⚠️  Breaking Changes

- release Nest Boot v8  ([#413](https://github.com/nest-boot/nest-boot/pull/413))

### 🧱 Updated Dependencies

- Updated @nest-boot/eslint-config to 8.0.2
- Updated @nest-boot/eslint-plugin to 8.0.1
- Updated @nest-boot/tsconfig to 8.0.0
- Updated @nest-boot/graphql to 8.0.4
- Updated @nest-boot/redis to 8.0.5

### ❤️ Thank You

- Xudong Huang @xudongcc

## 8.0.8-beta.0 (2026-10-10)

### 🧱 Updated Dependencies

- Updated @nest-boot/redis to 8.0.5-beta.4

## 8.0.7-beta.3 (2026-10-10)

### 🚀 Features

- ⚠️  **runtime:** require Node 24.21 and validate packed consumers ([#406](https://github.com/nest-boot/nest-boot/pull/406))

### ⚠️  Breaking Changes

- **runtime:** require Node 24.21 and validate packed consumers  ([#406](https://github.com/nest-boot/nest-boot/pull/406))

### 🧱 Updated Dependencies

- Updated @nest-boot/eslint-config to 8.0.2-beta.4
- Updated @nest-boot/eslint-plugin to 8.0.1-beta.5
- Updated @nest-boot/tsconfig to 8.0.0-beta.5
- Updated @nest-boot/graphql to 8.0.4-beta.3
- Updated @nest-boot/redis to 8.0.5-beta.3

### ❤️ Thank You

- Xudong Huang @xudongcc

## 8.0.7-beta.2 (2026-10-10)

### 🩹 Fixes

- **deps:** upgrade production dependencies and Nodemailer 10 ([#405](https://github.com/nest-boot/nest-boot/pull/405))

### 🧱 Updated Dependencies

- Updated @nest-boot/graphql to 8.0.4-beta.2
- Updated @nest-boot/redis to 8.0.5-beta.2

### ❤️ Thank You

- Xudong Huang @xudongcc

## 8.0.7-beta.1 (2026-10-10)

### 🚀 Features

- **eslint-config:** adopt JSDoc and retire TypeDoc ([#404](https://github.com/nest-boot/nest-boot/pull/404))

### 🧱 Updated Dependencies

- Updated @nest-boot/eslint-config to 8.0.2-beta.3
- Updated @nest-boot/eslint-plugin to 8.0.1-beta.4
- Updated @nest-boot/graphql to 8.0.4-beta.1
- Updated @nest-boot/redis to 8.0.5-beta.1

### ❤️ Thank You

- Xudong Huang @xudongcc

## 8.0.6-beta.0 (2026-10-09)

### 🧱 Updated Dependencies

- Updated @nest-boot/eslint-config to 8.0.2-beta.2
- Updated @nest-boot/eslint-plugin to 8.0.1-beta.3
- Updated @nest-boot/graphql to 8.0.4-beta.0
- Updated @nest-boot/redis to 8.0.4-beta.0

## 8.0.5-beta.0 (2026-10-09)

### 🧱 Updated Dependencies

- Updated @nest-boot/eslint-config to 8.0.2-beta.1
- Updated @nest-boot/eslint-plugin to 8.0.1-beta.2
- Updated @nest-boot/graphql to 8.0.3-beta.0
- Updated @nest-boot/redis to 8.0.3-beta.0

## 8.0.4-beta.0 (2026-10-09)

### 🧱 Updated Dependencies

- Updated @nest-boot/redis to 8.0.2-beta.1

## 8.0.3-beta.1 (2026-10-08)

This was a version bump only for @nest-boot/graphql-rate-limit to align it with other projects, there were no code changes.

## 8.0.3-beta.0 (2026-09-23)

### 🧱 Updated Dependencies

- Updated @nest-boot/eslint-config to 8.0.2-beta.0
- Updated @nest-boot/eslint-plugin to 8.0.1-beta.1
- Updated @nest-boot/graphql to 8.0.2-beta.0
- Updated @nest-boot/redis to 8.0.2-beta.0

## 8.0.2-beta.2 (2026-09-23)

### 🩹 Fixes

- **graphql-rate-limit:** cap refunded points at bucket capacity ([#368](https://github.com/nest-boot/nest-boot/pull/368))

### 🧱 Updated Dependencies

- Updated @nest-boot/redis to 8.0.1-beta.1

### ❤️ Thank You

- Xudong Huang @xudongcc

## 8.0.2-beta.1 (2026-09-20)

### 🩹 Fixes

- **graphql-rate-limit:** validate connection page sizes ([#338](https://github.com/nest-boot/nest-boot/pull/338))

### ❤️ Thank You

- Xudong Huang @xudongcc

## 8.0.2-beta.0 (2026-09-19)

### 🧱 Updated Dependencies

- Updated @nest-boot/eslint-config to 8.0.1-beta.0
- Updated @nest-boot/eslint-plugin to 8.0.1-beta.0
- Updated @nest-boot/tsconfig to 8.0.0-beta.4
- Updated @nest-boot/graphql to 8.0.1-beta.0

## 8.0.1-beta.0 (2026-09-17)

### 🧱 Updated Dependencies

- Updated @nest-boot/graphql to 8.0.0-beta.4

## 8.0.0-beta.3 (2026-09-08)

### 🚀 Features

- ⚠️  **auth:** rebuild authentication and authorization ([#316](https://github.com/nest-boot/nest-boot/pull/316))

### ⚠️  Breaking Changes

- **auth:** rebuild authentication and authorization  ([#316](https://github.com/nest-boot/nest-boot/pull/316))

### 🧱 Updated Dependencies

- Updated @nest-boot/eslint-config to 8.0.0-beta.3
- Updated @nest-boot/eslint-plugin to 8.0.0-beta.3
- Updated @nest-boot/tsconfig to 8.0.0-beta.3
- Updated @nest-boot/graphql to 8.0.0-beta.3

### ❤️ Thank You

- Xudong Huang @xudongcc

## 8.0.0-beta.2 (2026-08-31)

### 🧱 Updated Dependencies

- Updated @nest-boot/eslint-config to 8.0.0-beta.2
- Updated @nest-boot/eslint-plugin to 8.0.0-beta.2
- Updated @nest-boot/tsconfig to 8.0.0-beta.2
- Updated @nest-boot/graphql to 8.0.0-beta.2

## 8.0.0-beta.1 (2026-08-31)

### 🚀 Features

- ⚠️  migrate to NestJS 12 and ESM ([#312](https://github.com/nest-boot/nest-boot/issues/312))

### ⚠️  Breaking Changes

- migrate to NestJS 12 and ESM  ([#312](https://github.com/nest-boot/nest-boot/issues/312))

### 🧱 Updated Dependencies

- Updated @nest-boot/eslint-config to 8.0.0-beta.1
- Updated @nest-boot/eslint-plugin to 8.0.0-beta.1
- Updated @nest-boot/tsconfig to 8.0.0-beta.1
- Updated @nest-boot/graphql to 8.0.0-beta.1

### ❤️ Thank You

- Xudong Huang @xudongcc

## 7.5.4 (2026-08-31)

### 🧱 Updated Dependencies

- Updated @nest-boot/eslint-config to 7.3.5
- Updated @nest-boot/eslint-plugin to 7.2.5
- Updated @nest-boot/tsconfig to 7.3.5
- Updated @nest-boot/graphql to 7.3.5

## 7.5.3 (2026-08-29)

### 🩹 Fixes

- **graphql-rate-limit:** honor complexity options ([#304](https://github.com/nest-boot/nest-boot/pull/304), [#279](https://github.com/nest-boot/nest-boot/issues/279))

### 🧱 Updated Dependencies

- Updated @nest-boot/eslint-config to 7.3.4
- Updated @nest-boot/eslint-plugin to 7.2.4
- Updated @nest-boot/tsconfig to 7.3.4
- Updated @nest-boot/graphql to 7.3.4

### ❤️ Thank You

- Xudong Huang @xudongcc

## 7.5.2 (2026-08-29)

### 🧱 Updated Dependencies

- Updated @nest-boot/eslint-config to 7.3.3
- Updated @nest-boot/eslint-plugin to 7.2.3
- Updated @nest-boot/tsconfig to 7.3.3
- Updated @nest-boot/graphql to 7.3.3

## 7.5.1 (2026-08-28)

### 🚀 Features

- **config:** use URL-only environment connections ([8b50be63](https://github.com/nest-boot/nest-boot/commit/8b50be63))

### 🧱 Updated Dependencies

- Updated @nest-boot/eslint-config to 7.3.2
- Updated @nest-boot/eslint-plugin to 7.2.2
- Updated @nest-boot/tsconfig to 7.3.2
- Updated @nest-boot/graphql to 7.3.2

### ❤️ Thank You

- Xudong Huang @xudongcc

## 7.5.0 (2026-08-27)

### 🚀 Features

- **graphql-rate-limit:** support pluggable drivers ([#278](https://github.com/nest-boot/nest-boot/pull/278))

### 🧱 Updated Dependencies

- Updated @nest-boot/eslint-config to 7.3.1
- Updated @nest-boot/eslint-plugin to 7.2.1
- Updated @nest-boot/tsconfig to 7.3.1
- Updated @nest-boot/graphql to 7.3.1

### ❤️ Thank You

- Xudong Huang @xudongcc

## 7.4.0 (2026-08-12)

### 🧱 Updated Dependencies

- Updated @nest-boot/eslint-config to 7.3.0
- Updated @nest-boot/eslint-plugin to 7.2.0
- Updated @nest-boot/tsconfig to 7.3.0
- Updated @nest-boot/graphql to 7.3.0

## 7.3.1 (2026-06-17)

### 🧱 Updated Dependencies

- Updated @nest-boot/eslint-config to 7.2.1
- Updated @nest-boot/eslint-plugin to 7.1.1
- Updated @nest-boot/tsconfig to 7.2.1
- Updated @nest-boot/graphql to 7.2.1

## 7.3.0 (2026-06-17)

### 🧱 Updated Dependencies

- Updated @nest-boot/eslint-config to 7.2.0
- Updated @nest-boot/eslint-plugin to 7.1.0
- Updated @nest-boot/tsconfig to 7.2.0
- Updated @nest-boot/graphql to 7.2.0

## 7.2.0 (2026-06-07)

### 🚀 Features

- add row level security driver ([#236](https://github.com/nest-boot/nest-boot/pull/236))

### 🧱 Updated Dependencies

- Updated @nest-boot/eslint-config to 7.1.0
- Updated @nest-boot/eslint-plugin to 7.0.8
- Updated @nest-boot/tsconfig to 7.1.0
- Updated @nest-boot/graphql to 7.1.5

### ❤️ Thank You

- Xudong Huang @xudongcc

# @nest-boot/graphql-rate-limit

## 7.1.0

### Minor Changes

- e1614cc: feat(graphql-rate-limit): remove @nest-boot/redis dependency, manage Redis internally with env var support

## 7.0.4

### Patch Changes

- 3f42c62: add comprehensive TSDoc coverage and translate comments to English

## 7.0.3

### Patch Changes

- 372cb9e: chore: use defineConfig to configure eslint
- 372cb9e: fix: add typedoc

## 7.0.2

### Patch Changes

- bf35af9: fix: update @nestjs packages to version 11.1.9 across multiple packages
- 795f20d: fix: update @apollo/server to version 5.2.0

## 7.0.1

### Patch Changes

- a1a2490: fix: update @nest-boot dependencies to version 7.0.0 across multiple packages

## 7.0.0

### Minor Changes

- 34591c8: feat: 拆分 graphql 模块的 logger 和 rate limit 功能为独立模块

### Patch Changes

- 20f3262: fix: 重构 eslint-plugin 和移除 queue 模块
- f9c03c3: 修复 ESLint
- Updated dependencies [49659ef]
- Updated dependencies [34591c8]
- Updated dependencies [20f3262]
- Updated dependencies [79ef4a8]
- Updated dependencies [eec2ebc]
- Updated dependencies [b5e6548]
- Updated dependencies [f9c03c3]
- Updated dependencies [14895ac]
- Updated dependencies [aeedd1c]
  - @nest-boot/graphql@7.0.0

## 7.0.0-beta.6

### Patch Changes

- f9c03c3: 修复 ESLint
- Updated dependencies [f9c03c3]
  - @nest-boot/graphql@7.0.0-beta.7

## 7.0.0-beta.5

### Patch Changes

- 20f3262: fix: 重构 eslint-plugin 和移除 queue 模块
- Updated dependencies [20f3262]
  - @nest-boot/graphql@7.0.0-beta.6

## 7.0.0-beta.4

### Minor Changes

- 34591c8: feat: 拆分 graphql 模块的 logger 和 rate limit 功能为独立模块
