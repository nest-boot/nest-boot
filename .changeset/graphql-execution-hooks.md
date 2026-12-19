---
"@nest-boot/graphql": minor
"@nest-boot/graphql-rate-limit": minor
---

Replace `ResolverDecoratorHost` and its request hook types with Yoga plugins for operations and Nest interceptors for resolvers. Register plugins as singletons. The schema builder now applies static field costs even when using `GraphQLSchemaFactory.create()` directly.

Upgrade both packages together. The limiter passes prepared arguments directly to field execution and settles costs with the arguments used for resolution.
