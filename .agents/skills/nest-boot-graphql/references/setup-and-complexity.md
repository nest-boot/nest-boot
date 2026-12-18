# Module Setup, Rate Limiting & Operation Logging

## Dependencies & Root Registration

```bash
pnpm add @nest-boot/graphql @nest-boot/graphql-connection @nest-boot/graphql-rate-limit @nest-boot/graphql-logger \
  @nest-boot/database @nest-boot/logger @nest-boot/request-context @nest-boot/validator \
  @mikro-orm/core @mikro-orm/sql "@apollo/server@^6" "@as-integrations/express5@^2" \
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
- `maxRecursiveSelections` defaults to `10_000`. Apollo counts recursive selections per operation during validation (HTTP 400). The rate limiter separately caps analysis at 10,000 field visits across concrete types (HTTP 429).
- `autoSchemaFile`: `"schema.gql"`. Use `true` for in-memory builds. Nest Boot binds resolvers, transforms the schema once, and sorts it for both Apollo and SDL output.
- `debug`, `graphiql` and `introspection` independently default to `configService.isDebug`. In production, `DEBUG=true` turns on all three defaults. In development, `DEBUG=false` turns them off. Set explicit options independently. For example, `debug: false` hides internal error details without disabling the editor or schema introspection.
- Control resolver exposure through Nest imports and provider registration. Resolver, scalar, plugin and feature discovery covers the entire current application.
- Use `@ResolveField()` and inject services into the resolver for computed fields or masking.
- Nested `@ResolveField()` handlers default to `fieldResolverEnhancers: []`. Opt into `"guards"`, `"interceptors"` and `"filters"` independently. Root operations keep all three.
- Singleton resolvers are shared. For `Scope.REQUEST` and `Scope.TRANSIENT`, the subscription method, `filter` and `resolve` share one resolver instance per subscription. GraphiQL 6 and `graphql-sse` clients use the same GraphQL path for subscriptions (JSON POST with `Accept: text/event-stream`, one connection per subscription). Errors from `resolve` affect one event. An error from the event source ends the stream after a final GraphQL error.
- Maps unhandled resolver errors after application filters without installing an `APP_FILTER`.
- Auto-attaches static `complexity` estimators from concrete `@ObjectType` return classes, including subscription results.

For a domain error, throw a Nest exception such as `new NotFoundException("Project not found", { errorCode: "PROJECT_NOT_FOUND" })` in the service. GraphQL exposes `errorCode` as `extensions.code`. Omit it to keep the HTTP status name (e.g. `UNAUTHORIZED` or `FORBIDDEN`). Structured validation failures keep `BAD_USER_INPUT`.

To extend the schema from a feature module, register a singleton provider extending `GraphQLSchemaTransformer`. Its `transform(schema)` method returns a schema or a promise. The framework awaits each transformer before calling the application’s `transformSchema`. Use `withFieldArgsTransform` on a mapped field to prepare arguments before its final resolver.

Import static `GraphQLConnectionModule` directly in each feature module whose Service injects `ConnectionManager` (never call `.forRoot()` / `.forRootAsync()` in feature modules).

## Query Complexity & Leaky-Bucket Rate Limiting (`@nest-boot/graphql-rate-limit`)

`GraphQLRateLimitModule` uses `RedisModule`'s shared `Redis` client automatically when `RedisModule.forRoot()` is registered in `AppModule` (falling back to `MemoryGraphQLRateLimitDriver` per process unless explicit `driver` or `connection` options are supplied).

`GraphQLRateLimitStorage.reserve()` and `refund()` take finite, non-negative amounts. Custom drivers implement `adjust(input)` and atomically add signed `input.points` after time-based recovery. Reservations decrease the balance and refunds increase it. Reject overdrafts without deducting points and cap refunds at `maximumAvailable`.

Default budgets (modeled on Shopify's GraphQL Admin API):

- Bucket capacity `maximumAvailable`: `2000` points, `restoreRate`: `100` points/second per client IP (`getId` customizable).
- Single-operation ceiling `maxComplexity`: **`1000` points** (`HTTP 429` + GraphQL `TOO_MANY_REQUESTS` when exceeded).
- Field costs:
  - Scalars and enums use `defaultComplexity` (default `0`). `__typename` always costs zero.
  - Composite object/interface/union fields: `1 + childComplexity`.
  - For an interface or union, sum the selected fields for each concrete type and reserve the largest total. Overlapping fragments merge by response key. Distinct aliases are charged separately.
  - Root `@Mutation`: `10` base points (override via `@Mutation(() => ..., { mutationComplexity: 0 })`) + selection cost.
  - `Connection`: reserves `(2 + filterCost) + limit * (1 + childComplexity)` before execution, then on success settles to `(2 + filterCost) + edges.length` and refunds unused points to the bucket.
  - `Count`: `10 + filterCost`.
- Opening a subscription checks the static complexity limit without spending points. Prepare arguments once per selection for each query, mutation or accepted event. Use only `fieldNodes` and `variableValues` from transform info. The parent object and path may not exist yet. After preparation the limiter checks the final cost and reserves it once before resolution. A failed preparation or rejected debit spends nothing. Successful execution refunds unused points to the same client bucket. When measured cost exceeds the reservation, log both amounts and keep the original debit. `actualQueryCost` reports the points charged after refunds. Failed or interrupted execution retains the reservation. On a settlement error, log the failure and report the reserved cost. Never retry a refund or interrupt the operation or subscription. In-flight work can finish.
- Successful queries, mutations and individual subscription events expose `extensions.cost` (`requestedQueryCost`, `actualQueryCost`, `throttleStatus`).
- Custom field costs can be declared via `@Field(() => ..., { complexity: ({ args, childComplexity }) => ... })`, `@Complexity({ value, multipliers })`, or `defineComplexity(ReturnType, estimator)`.

## Operation Logging (`@nest-boot/graphql-logger`)

`GraphQLLoggerModule` attaches `{ operation: { id: queryHash, name: operationName, type } }` onto `@nest-boot/logger`'s structured request context without logging raw query documents or sensitive variable payloads.
