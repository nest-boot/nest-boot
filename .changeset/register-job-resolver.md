---
"@nest-boot/queue-api": minor
"@nest-boot/graphql": minor
"@nest-boot/common": minor
---

Register job queries with `QueueApiModule.forRoot()` or `forRootAsync()`. Set resolver decorators on the registration options. Feature modules can import `QueueApiModule` for job services.

Remove `withDynamicController` and `withDynamicResolver`. Use `createDynamicController` or `createDynamicResolver` when declaring controllers and providers.
