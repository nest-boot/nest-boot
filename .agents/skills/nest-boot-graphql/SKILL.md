---
name: nest-boot-graphql
description: Design, expose, query, and review GraphQL schemas, resolvers, cursor connections, complexity budgets, and operation logs with @nest-boot/graphql, @nest-boot/graphql-connection, @nest-boot/graphql-rate-limit, and @nest-boot/graphql-logger. Use when configuring GraphQLModule, registering enums, pairing @InputType/@ArgsType with @nest-boot/validator, building snake_case ConnectionBuilder definitions and standalone Count queries, resolving MikroORM Ref fields with DataLoader, or preventing TOO_MANY_REQUESTS query-complexity failures.
---

# Nest Boot v8 GraphQL, Connections & Complexity Guide

Build code-first GraphQL APIs on `@nest-boot/graphql` (GraphQL Yoga + GraphQL.js 17 + Express 5), `@nest-boot/graphql-connection` (`^8.3.0`), `@nest-boot/graphql-rate-limit`, and `@nest-boot/graphql-logger`.

## Core Principles

1. **Import all GraphQL decorators from `@nest-boot/graphql` (never `@nestjs/graphql`) and document every schema element.**
   `@nest-boot/eslint` (`nest-boot/graphql-no-direct-nestjs-import`) enforces importing `@Field`, `@ObjectType`, `@InputType`, `@ArgsType`, `@Resolver`, `@Query`, `@Mutation`, `@ResolveField`, `GraphQLEnumOptions`, `ID`, `Int`, `Float`, and mapped-type helpers from `@nest-boot/graphql`, and `nest-boot/graphql-require-description` enforces non-empty `description` options on every concrete `@ObjectType`, `@InterfaceType`, `@InputType`, `@Field`, `@Query`, `@Mutation`, `@Subscription`, `@ResolveField`, named `@Args`, `GraphQLEnumOptions` (including `valuesMap` member descriptions), `createUnionType`, and scalar. The schema builder applies the return class’s static `complexity` to single-object fields unless the field sets its own cost. Declare list item types explicitly with `@Field(() => [Book])` and match nullability to the TypeScript property (`nest-boot/graphql-field-config-from-types`). Keep `@Resolver(() => Book)` callbacks free of side effects because registration and schema construction both need the type.

2. **Pair `@InputType()` / `@ArgsType()` with `@nest-boot/validator` (Zod v4).**
   Never use `class-validator` or `class-transformer`. Decorate input fields with `@Field(() => ...)` and `@ZodField((z) => ...)`, and derive partial/picked update inputs with `ZodPartialType(CreateXInput, PartialType)`. `@nest-boot/graphql` automatically maps `ZodValidationException` to GraphQL `BAD_USER_INPUT` with sanitized `extensions.validationErrors`.

3. **Keep resolvers thin and access persistence only through Services.**
   In `@nest-boot/eslint/app`, resolvers are Entry classes: they never inject `*Repository`, `EntityManager`, or `ConnectionManager`. Resolve `Ref<T>` associations in `@ResolveField` via `await entity.relation.load({ dataloader: true })` (or `loadOrFail`), and delegate paginated `Connection` / `Count` queries and mutations to domain Services.

4. **Use `ConnectionBuilder` (`snake_case` fields) + `ConnectionManager.find` & standalone `cm.count`.**
   - Declare one shared definition in `connections/<stem>.connection-definition.ts` using lowercase `snake_case` field names (`SnakeCaseIdentifier` is enforced at compile time).
   - Subclass `Connection`, `ConnectionArgs`, and `CountArgs` in `dtos/`.
   - Callers **must** supply either `first` or `last` (`1..100`), never neither and never both.
   - `ConnectionResult<T>` contains **only** `{ edges, pageInfo }`—there is no `totalCount` on `Connection` and no `{ info }` option on `cm.find`. Expose counts as separate `@Query(() => Count)` fields backed by `cm.count(ConnectionClass, args, { where })` (bounded at `10,000` with `CountPrecision.EXACT | AT_LEAST`).

5. **Design schemas and client queries within `@nest-boot/graphql-rate-limit` budgets (`maxComplexity: 1000`).**
   - Connections reserve `baseCost + limit * (1 + childComplexity)` points before execution and refund unused capacity on success.
   - **Client query discipline**: Never nest 1:N connections (such as `children`, `comments`, `labels`, `relations`, `files`) inside list-page queries (`issues(first: 30)`), which multiplies child complexity by `30` and trips `maxComplexity: 1000` (`HTTP 429 TOO_MANY_REQUESTS`). Fetch 1:N sub-connections on detail views.
   - Programmatic client filters must use structured `filter: { ... }` variables; reserve `query: "..."` for human free-text / `search-syntax` search inputs.

## References

- [Module Setup, Rate Limiting & Operation Logging](references/setup-and-complexity.md) — `GraphQLModule` defaults (`useGlobalPrefix: true`, `autoSchemaFile: "schema.gql"`), leaky-bucket complexity rules, `@Complexity`, and `GraphQLLoggerModule`.
- [Cursor Connections, Filtering, Search & Standalone Counts](references/connections-and-filtering.md) — `ConnectionBuilder` `snake_case` fields, custom predicate callbacks, `X-Timezone-Offset` whole-day dates, `@SearchableProperty` full-text search, and `ConnectionManager`.
- [Inputs, Enums, `Ref<T>` Field Resolution & Schema Verification](references/inputs-enums-and-relations.md) — `GraphQLEnumOptions`, `@ZodField` inputs, DataLoader `Ref<T>` resolution, dynamic resolvers, and schema/codegen checks.
