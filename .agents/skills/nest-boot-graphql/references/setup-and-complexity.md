# Module Setup, Rate Limiting & Operation Logging

## Dependencies & Root Registration

```bash
pnpm add @nest-boot/graphql @nest-boot/graphql-connection @nest-boot/graphql-rate-limit @nest-boot/graphql-logger \
  @nest-boot/database @nest-boot/logger @nest-boot/request-context @nest-boot/validator \
  @mikro-orm/core @mikro-orm/sql \
  express "graphql@^17.1.0" ioredis zod
```

Register `GraphQLModule.forRoot()`, `GraphQLRateLimitModule.forRoot()`, `GraphQLLoggerModule.forRoot()`, and `ValidatorModule.forRoot()` (or `.forRootAsync(...)`) in `AppModule`:

```ts
import { GraphQLModule } from "@nest-boot/graphql";
import { GraphQLLoggerModule } from "@nest-boot/graphql-logger";
import { GraphQLRateLimitModule } from "@nest-boot/graphql-rate-limit";
import { ValidatorModule } from "@nest-boot/validator";
import { Module } from "@nestjs/common";

@Module({
  imports: [
    ValidatorModule.forRoot(),
    GraphQLModule.forRoot(),
    GraphQLLoggerModule.forRoot(),
    GraphQLRateLimitModule.forRoot(),
  ],
})
export class AppModule {}
```

### `GraphQLModule` Defaults

- `path`: `"/graphql"` with **`useGlobalPrefix: true`** (so `app.setGlobalPrefix("api")` mounts GraphQL at `/api/graphql` automatically)
- `maxRecursiveSelections` defaults to `10_000`. Nest Boot counts recursive selections per operation during validation. GraphQL separately caps argument and cost analysis at 10,000 field visits across concrete types (HTTP 429).
- `autoSchemaFile`: `"schema.gql"`. Use `true` for in-memory builds. Nest Boot binds resolvers, transforms the schema once, and sorts it for both Yoga and SDL output.
- The `debug`, `graphiql` and `introspection` options each default to `!configService.isProduction`. Setting `DEBUG` no longer changes error visibility, editor access or schema introspection. Each explicit option overrides only its own default.
- Let Yoga handle HTTP methods, content negotiation and status codes. Check `errors` even on HTTP 200. A 406 response can follow a successful write. For cookie authentication, restrict origins and enforce CSRF protection upstream of Yoga's permissive CORS defaults.
- Use Yoga's `defaultHeaders` (JSON string) for editable defaults or `additionalHeaders` (object) for fixed headers. Only embed trusted, non-secret values in the page.
- During feature registration, use `getObjectTypeName(target)` from `@nest-boot/graphql` for the name declared by the class’s own `@ObjectType()`. An undecorated subclass returns `undefined`. Inspect `GraphQLSchemaHost.schema` after initialization to check the final schema.
- Control resolver exposure through Nest imports and provider registration. Resolver, scalar, plugin and feature discovery covers the entire current application.
- Use `@ResolveField()` and inject services into the resolver for computed fields or masking.
- Nested `@ResolveField()` handlers default to `fieldResolverEnhancers: []`. Opt into `"guards"`, `"interceptors"` and `"filters"` independently. Root operations keep all three.
- Singleton resolvers are shared. For `Scope.REQUEST` and `Scope.TRANSIENT`, the subscription method, `filter` and `resolve` share one resolver instance per subscription. Yoga's built-in GraphiQL editor and `graphql-sse` clients use the same GraphQL path for subscriptions (`Accept: text/event-stream`, GET from GraphiQL or POST from `graphql-sse`). Yoga handles server-side SSE and slows pulls when the writer stalls. Bound push-based sources separately. Errors from `resolve` affect one event. An error from the event source ends the stream after a final GraphQL error.
- Maps unhandled resolver errors after application filters without installing an `APP_FILTER`.
- The schema builder uses the static `complexity` of a single concrete object return type, including subscription results. Explicit field costs (even `0`) take precedence. Lists do not inherit item costs.
- Use Yoga plugins for operations and Nest interceptors for individual resolvers. Nest Boot loads `plugins`, then singleton `@Plugin()` providers, then `@Plugin({ order: "last" })` providers such as the rate limiter.

Use Nest exceptions in shared services, guards and pipes. `UnauthorizedException` and `ForbiddenException` produce `UNAUTHORIZED` and `FORBIDDEN`. Before execution, a Nest HTTP exception supplies its status from `getStatus()`. Structured validation failures keep `BAD_USER_INPUT` and `validationErrors`.

In GraphQL-specific code import `GraphQLError` from `graphql`. For a field failure, throw `new GraphQLError("Invalid cursor", { extensions: { code: "BAD_USER_INPUT" } })`. Read `errors[].extensions.code` alongside partial data even on HTTP 200. A code alone never selects a status. Only set `extensions.http.status` when rejecting the entire operation, e.g. `429` with `TOO_MANY_REQUESTS`. An open SSE stream reports failures in events.

To extend the schema from a feature module, register a singleton provider extending `GraphQLSchemaTransformer`. Its `transform(schema)` method returns a schema or a promise. The framework awaits each transformer before calling the application’s `transformSchema`. Use `withFieldArgsTransform` for feature-specific expansion and validation. GraphQL prepares the selected fields before the first resolver even without a rate limiter. Keep transforms read-only. Custom View rejects invalid IDs and invalid combined criteria with HTTP 400 and `BAD_USER_INPUT`. Test admission through the Yoga endpoint. Direct `graphql()` calls run transforms at field resolution.

Import static `GraphQLConnectionModule` directly in each feature module whose Service injects `ConnectionManager` (never call `.forRoot()` / `.forRootAsync()` in feature modules).

## Query Complexity & Leaky-Bucket Rate Limiting (`@nest-boot/graphql-rate-limit`)

`GraphQLRateLimitModule` uses `RedisModule`'s shared `Redis` client automatically when `RedisModule.forRoot()` is registered in `AppModule` (falling back to `MemoryGraphQLRateLimitDriver` per process unless explicit `driver` or `connection` options are supplied).

`GraphQLRateLimitStorage.reserve()` and `refund()` take finite, non-negative amounts. Custom drivers implement `adjust(input)` and atomically add signed `input.points` after time-based recovery. Reservations decrease the balance and refunds increase it. Reject overdrafts without deducting points and cap refunds at `maximumAvailable`.

Default budgets (modeled on Shopify's GraphQL Admin API):

- Bucket capacity `maximumAvailable`: `2000` points, `restoreRate`: `100` points/second per client IP (`getId({ req })` accepts the GraphQL context).
- Single-operation ceiling `maxComplexity`: **`1000` points** (`HTTP 429` + GraphQL `TOO_MANY_REQUESTS` when exceeded).
- Field costs:
  - Scalars and enums use `defaultComplexity` (default `0`). `__typename` always costs zero.
  - Composite object/interface/union fields: `1 + childComplexity`.
  - For an interface or union, sum the selected fields for each concrete type and reserve the largest total. Overlapping fragments merge by response key. Distinct aliases are charged separately.
  - Root `@Mutation`: `10` base points (override via `@Mutation(() => ..., { mutationComplexity: 0 })`) + selection cost.
  - `Connection`: reserves `(2 + filterCost) + limit * (1 + childComplexity)` before execution, then on success settles to `(2 + filterCost) + edges.length` and refunds unused points to the bucket.
  - `Count`: `10 + filterCost`.
- Let Yoga report field argument coercion failures at their response paths. Skip preparation and pricing for the invalid branch, preserving other fields and earlier mutation writes. Invalid variables and explicit rejections from argument transforms still stop the operation before resolution.
- Opening a subscription checks the static complexity limit without spending points. Prepare arguments once per selection for each query, mutation or accepted event. Use only `fieldNodes` and `variableValues` from transform info. The parent object and path may not exist yet. After preparation the limiter checks the final cost and reserves it once before resolution. A failed preparation, disconnect during preparation or rejected debit spends nothing. Settle queries and mutations in `onExecuteDone` and individual events in `onNext` after regular application plugins have processed the result. Successful execution refunds unused points to the same client bucket. When measured cost exceeds the reservation, log both amounts and keep the original debit. `actualQueryCost` reports the points charged after refunds. Failed or interrupted execution retains the reservation. On a settlement error, log the failure and report the reserved cost. Never retry a refund or interrupt the operation or subscription. In-flight work can finish. Do not start new child fields after the operation ends.
- Successful queries, mutations and individual subscription events expose `extensions.cost` (`requestedQueryCost`, `actualQueryCost`, `throttleStatus`).
- Custom field costs can be declared via `@Field(() => ..., { complexity: ({ args, childComplexity }) => ... })`, `@Complexity({ value, multipliers })`, or `defineComplexity(ReturnType, estimator)`.

## Operation Logging (`@nest-boot/graphql-logger`)

`GraphQLLoggerModule` attaches `{ operation: { id: sha256(document), name: operationName, type } }` onto `@nest-boot/logger`'s structured request context without logging raw query documents or sensitive variable payloads.
