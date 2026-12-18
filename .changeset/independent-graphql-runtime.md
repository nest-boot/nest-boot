---
"@nest-boot/graphql": minor
"@nest-boot/eslint": minor
"@nest-boot/auth": patch
"@nest-boot/custom-field": patch
"@nest-boot/custom-view": patch
"@nest-boot/file": patch
"@nest-boot/graphql-connection": patch
"@nest-boot/graphql-logger": patch
"@nest-boot/graphql-rate-limit": patch
"@nest-boot/job-history": patch
---

Use Nest Boot’s code-first schema builder with Apollo Server 5 on Express 5. Configure Apollo directly with `GraphQLModuleOptions` in `GraphQLModule.forRoot()` or `forRootAsync()`. Supply explicit return type functions for queries, mutations, and subscriptions. Each build applies schema transforms once for both Apollo and the optional SDL output. Applications can drop `@nestjs/graphql` and `@nestjs/apollo`. Register enum definitions and extra schema roots with `GraphQLModule.forFeature({ enums, types })` or `forFeatureAsync()`. Remove `include` from GraphQL module options. Discovery covers all modules in the current Nest application, including Apollo plugins. Review module imports and registered providers to control resolver exposure. Schema builds leave caller-provided scalar mappings unchanged. Auth registers only the catalogs needed by enabled features. Defaults preserve the identity of object-valued enum members. Nested `@ResolveField()` handlers always use Nest exception filters, even with `fieldResolverEnhancers: []`. Remove `"filters"` from existing lists. Only `"guards"` and `"interceptors"` are supported.

Upgrade the editor to GraphiQL 6. Subscriptions automatically use server-sent events on the GraphQL endpoint. Request-scoped and transient resolvers share one instance per subscription across the handler, filter and resolve callbacks. Cancellation stops pending field resolution across asynchronous argument preparation and charges. Each operation or event uses a single rate-limit identity for all charges and refunds. Subscriptions inherit static complexity from their return type. Remove the `subscriptions` option and replace WebSocket clients with `graphql-sse` in its default distinct connection mode. With `GraphQLRateLimitModule` enabled, each subscription event reports its own charge and remaining balance in `extensions.cost`. Queries, mutations and subscription events refund unused points on success and retain successful debits on execution errors. Late argument transforms cannot charge a settled execution. Move field middleware logic to `@ResolveField()` handlers. Remove `@UseFieldMiddleware()`, field `middleware` options and `buildSchemaOptions.fieldMiddleware`. Reject unsupported POST response formats before executing mutations. Disable debug mode to hide internal errors from resolvers and field getters. Duplicate enum registrations must use the same object identities for member values. Errors in `resolve` affect one event. A failed event source sends a final GraphQL error and completes the stream.
