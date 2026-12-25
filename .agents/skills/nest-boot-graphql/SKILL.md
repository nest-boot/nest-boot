---
name: nest-boot-graphql
description: Design, expose, query, and review GraphQL schemas, resolvers, cursor connections, cost budgets, and operation logs with @nest-boot/graphql, @nest-boot/graphql-connection, @nest-boot/graphql-rate-limit, and @nest-boot/graphql-logger. Use when configuring GraphQLModule, registering enums, pairing @InputType/@ArgsType with @nest-boot/validator, building snake_case ConnectionBuilder definitions and standalone Count queries, resolving MikroORM Ref fields with DataLoader, or preventing TOO_MANY_REQUESTS query cost failures.
---

# Nest Boot GraphQL

## Build the schema

- Use identical `UPPER_SNAKE_CASE` names and string values for static enum members.
- Call `describeEnumType` once beside each static enum and pass the enum directly to `GraphQLModule.forFeature`. Create each dynamic enum once with `createDynamicEnumType`. Share the returned reference across features and contribute only `{ type, values }` per feature. Member descriptions are optional for dynamic enums. Schema construction rejects conflicting member definitions.
- Register the original resolver class. Keep type callbacks pure because registration and schema construction both evaluate them. Inject workspace policy into a fixed guard for request-time checks.
- Name mutations resource first. Pair `projectUpdate` with `ProjectUpdateInput` in `project-update.input.ts` and use `ProjectUpdatePayload` for a dedicated payload.
- Pair GraphQL inputs with `@ZodField`. For updates use `ZodPartialType(ProjectCreateInput, PartialType)` so validation and schema metadata agree.
- Use the full resource name at the GraphQL root (`issueLabel`, `issueLabels`, `issueLabelCreate`). Keep scoped fields short (`Issue.labels`, `Project.labels`, `Issue.comments`, `Project.comments`).
- For existing related records, use `leaderId` for a single reference and `memberIdsToAdd` on create and update. Add `memberIdsToRemove` on update. Apply both lists atomically, ignore duplicates and reject overlap. Omitted or empty lists leave links unchanged. Keep operations with independent permissions or lifecycles separate.
- Resolve to-one relations with `ref.load({ dataloader: true })`. Nested field resolvers run without guards, interceptors or filters by default. Enable the needed `fieldResolverEnhancers` and keep shared authorization in services.

## Connections and cost

- Import `GraphQLConnectionModule` directly in features that expose connections. It registers `CountPrecision` and `OrderDirection` without root configuration.
- Share a `ConnectionBuilder` definition between the connection and its standalone `Count` query. Pass the same visibility predicate to `IssueConnection.find` and `IssueConnection.count`. Return count precision because a capped result is a lower bound.
- Request one of `first` or `last` (1–100). Use structured `filter` variables for programmatic filters and `query` for human search input.
- With `GraphQLRateLimitModule`, a connection reserves `2 + filterCost + limit + childCost`. Only `edges` multiplies its estimated child cost by the limit. A nested connection on 30 parents multiplies its cost by 30. Move expensive child lists to detail views to stay under the default 1,000-point limit. Use `listSize` for lists and `cost` for one invocation.
- Prepare transformed arguments before any mutation writes, even when rate limiting is disabled. With rate limiting, each accepted subscription event reserves independently. Success refunds unused capacity. Failure or interruption retains the reservation.

## Errors and subscriptions

Use Nest exceptions in shared services and `GraphQLError` with `extensions.code` in GraphQL-specific code. Set an HTTP status only when rejecting the whole operation. Check `errors` alongside partial data even on HTTP 200. Avoid blindly retrying writes after a 406 because Yoga can negotiate the response after execution.

Yoga serves SSE at the same endpoint. Bound push-based sources and release them on cancellation.

## References

- [Module Setup, Rate Limiting & Operation Logging](references/setup-and-cost.md)
- [Cursor Connections, Filtering, Search & Standalone Counts](references/connections-and-filtering.md)
- [Inputs, Enums, `Ref<T>` Field Resolution & Schema Verification](references/inputs-enums-and-relations.md)
