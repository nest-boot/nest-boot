---
"@nest-boot/auth": minor
"@nest-boot/common": minor
"@nest-boot/file": minor
"@nest-boot/graphql": patch
"@nest-boot/health-check": minor
"@nest-boot/jwt": minor
"@nest-boot/mastra": minor
"@nest-boot/metrics": minor
"@nest-boot/queue-api": minor
---

Register HTTP endpoints with `createDynamicController(Base, decorators?, name?)` and Nest's `Controller` decorator. Requires `@nestjs/common` 12.6.1 or later in the v12 series for decorators that return a replacement class. `MastraController` is now abstract. Register the HTTP endpoints through `MastraServerModule.forRoot()` or `forRootAsync()`.

Use the `*ModuleExtrasOptions` types for synchronous registration options in Auth, File, Health Check, JWT, Mastra Server, Metrics, and Queue API.

Reuse the configured JWKS path in global prefix exclusions. `JwtService.jwksPath` has been removed.

The `setExtras()` transform can access the options host as its third argument. File shares its download path through this host.
