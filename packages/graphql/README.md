# @nest-boot/graphql

Yoga-backed `GraphQLModule`, field cost defaults, GraphQL error mapping, and synchronous resolver configuration helpers for Nest Boot applications.

## Schema registration

Nest Boot builds a code-first schema and serves it with GraphQL Yoga and GraphQL.js 17 on Express 5. Install the HTTP runtime with `pnpm add @nest-boot/graphql "graphql@^17.1.0" express`.

Register `GraphQLModule.forRoot()` once. The framework binds the resolvers, runs the schema transforms once per build, and sorts the schema before serving it and writing `schema.gql`. Set `autoSchemaFile: true` for an in-memory schema.

The `debug`, `graphiql` and `introspection` options each default to `!configService.isProduction`. Setting `DEBUG` no longer changes error visibility, editor access or schema introspection. Each explicit option overrides only its own default.

Nest Boot discovers resolvers, scalars, Yoga plugins and feature registrations across the current application's modules. Each schema starts with the application's resolvers and follows field and argument types. Use `GraphQLModule.forFeature({ types: [Article] })` for additional roots, such as concrete implementations returned through an interface.

Call `describeEnumType(Status, options)` beside the TypeScript `enum Status` declaration and register `GraphQLModule.forFeature({ enums: [Status] })`. For dynamic enums, export `const Role = createDynamicEnumType({ name: "Role", description: "User roles." })` once. Each enabled feature supplies members through `GraphQLModule.forFeature({ enums: [{ type: Role, values }] })`. Schema generation merges matching contributions and rejects conflicting definitions or ambiguous internal values. A definition supplies the mapping for a field. To expose an otherwise unused enum through introspection, include its type reference in `types` as well.

Use `getObjectTypeName(Book)` to read the name declared by `@ObjectType()` before building a schema. It returns `undefined` for a class without its own declaration. To inspect the final schema, use `GraphQLSchemaHost.schema` after application initialization.

Use `@ObjectType({ cost: 5 })` for a static default and `@Field({ cost: 0 })` for an override. Resolver decorators also accept `cost: (args) => number` for one invocation. Use `listSize: { slicingArguments: ["limit"] }` for lists. The limiter accounts for selected children automatically, measures array lengths when resolvers return and adds 10 points per root mutation field. All costs must be non-negative safe integers.

Use Yoga plugins for operations and Nest interceptors for individual resolvers. Nest Boot loads `plugins` first, followed by singleton `@Plugin()` providers and then `@Plugin({ order: "last" })` providers.

Yoga handles HTTP requests and response formats. Check `errors` even on HTTP 200. A mutation may already have run when the server returns HTTP 406. Yoga's default CORS policy allows credentials from any origin. Restrict origins and enforce CSRF protection before Yoga when using cookie authentication.

## Subscriptions

Declaring `@Subscription()` enables GraphQL over SSE on the same endpoint as queries and mutations. Use Yoga's built-in GraphiQL editor or the `graphql-sse` client in its default distinct connection mode with `createClient({ url: "/graphql" })`. Include the application prefix in the URL when configured. GraphiQL uses GET and `graphql-sse` uses POST. Both send `Accept: text/event-stream`. The `graphiql` option controls only the editor.

With `Scope.REQUEST` or `Scope.TRANSIENT`, each subscription gets its own resolver instance. Its subscription method, `filter` and `resolve` callbacks share the instance for the lifetime of the stream. Singleton resolvers remain shared.

With `GraphQLRateLimitModule`, queries, mutations and subscription events each reserve the full estimated cost before execution. On success, the limiter refunds unused points. If measured cost exceeds the reservation, the limiter logs both values and leaves the balance unchanged. `extensions.cost.actualQueryCost` reports the points charged after refunds. Execution errors retain the reservation. A pricing or refund failure during settlement is logged and preserves the reserved charge, the result and the subscription. Cancelling a subscription discards events still awaiting a source value or filter.

A `resolve` callback error affects only the current event. An error from the event source produces a final GraphQL error and completes the stream.

## Calendar Dates

Use `@Field(() => GraphQLDate, { description: "The planned start date." })` to expose a date-only field. The GraphQL `Date` scalar accepts and returns valid `YYYY-MM-DD` strings. `calendarDateSchema` validates the same format in Zod inputs and non-GraphQL callers.

## `createDynamicResolver`

Use `createDynamicResolver(BaseResolver, decorators)` inside `ConfigurableModuleBuilder.setExtras()` when a GraphQL extension module configures class `decorators` (including `@Public()`, `@SkipThrottle()`, `@UseGuards()`, `@UseInterceptors()`, `@UsePipes()`, and `@UseFilters()`) synchronously before NestJS scans module metadata:

```ts
import { ConfigurableModuleBuilder } from "@nest-boot/common";
import { createDynamicResolver } from "@nest-boot/graphql";

export const { ConfigurableModuleClass } =
  new ConfigurableModuleBuilder<UploadModuleOptions>()
    .setClassMethodName("forRoot")
    .setExtras<{ decorators?: readonly ClassDecorator[] }>(
      { decorators: undefined },
      (definition, { decorators = [] }) => ({
        ...definition,
        providers: [
          ...(definition.providers ?? []),
          {
            provide: UploadResolver,
            useClass: createDynamicResolver(UploadResolver, decorators),
          },
        ],
        exports: [...(definition.exports ?? []), UploadResolver],
      }),
    )
    .build();
```

When `decorators` is omitted or empty, `createDynamicResolver` returns `BaseResolver` unchanged. Otherwise, it creates an isolated subclass with the given decorators applied at module definition time so both `forRoot({ decorators })` and `forRootAsync({ decorators, useFactory: ... })` register standard NestJS resolver classes.

Use `@ResolveField()` with injected services for computed or formatted fields. Root operations run Nest guards, interceptors and exception filters. Nested `@ResolveField()` handlers opt into each through `fieldResolverEnhancers`, which defaults to `[]`. For example, set `fieldResolverEnhancers: ["guards", "filters"]` to run guards and application filters on nested fields. The filter setting also applies when a request-scoped resolver fails to initialize. GraphQL always maps unhandled resolver errors.
