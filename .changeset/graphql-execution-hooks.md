---
"@nest-boot/graphql": minor
"@nest-boot/graphql-rate-limit": minor
---

Replace `ResolverDecoratorHost` and its request hook types with Yoga plugins for operations and Nest interceptors for resolvers. Register plugins as singletons. The schema builder now applies static field costs even when using `GraphQLSchemaFactory.create()` directly.

Upgrade both packages together. GraphQL shares prepared arguments between resolvers and the rate limiter for estimation and settlement.

Stop pending field work after cancellation or completion and reject subscriptions that finish building their context after shutdown starts. The limiter settles each event after regular application plugins process its result. Explicit resolver errors retain their public message and code even with a private cause. Subscription source errors preserve Nest HTTP exception codes.
