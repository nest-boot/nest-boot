---
"@nest-boot/queue-api": minor
"@nest-boot/graphql": minor
"@nest-boot/common": minor
---

Register job queries with `QueueApiModule.forRoot()` or `forRootAsync()`. Set resolver decorators on the registration options. Feature modules can import `QueueApiModule` for job services.

Remove `createDynamicController`, `withDynamicController`, `createDynamicResolver`, and `withDynamicResolver`. Use `configureController` or `configureResolver` when declaring controllers and providers.
