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

Use Nest Boot’s code-first schema builder with Apollo Server 5 on Express 5. Configure Apollo directly with `GraphQLModuleOptions` in `GraphQLModule.forRoot()` or `forRootAsync()`. Supply explicit return type functions for queries, mutations, and subscriptions. Each build applies schema transforms once for both Apollo and the optional SDL output. Applications can drop `@nestjs/graphql` and `@nestjs/apollo`. Register enum definitions and extra schema roots with `GraphQLModule.forFeature({ enums, types })` or `forFeatureAsync()`. Each schema uses its own resolver graph and feature configuration. Auth registers only the catalogs needed by enabled features.

Upgrade the editor to GraphiQL 6. Subscriptions automatically use server-sent events on the GraphQL endpoint. Remove the `subscriptions` option and replace WebSocket clients with `graphql-sse` in its default distinct connection mode. With `GraphQLRateLimitModule` enabled, each subscription event reports its own charge and remaining balance in `extensions.cost`.
