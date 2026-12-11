---
"@nest-boot/common": minor
"@nest-boot/file": patch
"@nest-boot/health-check": patch
"@nest-boot/jwt": patch
"@nest-boot/mastra": minor
"@nest-boot/metrics": minor
---

Register HTTP endpoints with `createDynamicController(Base, decorators?, name?)` and Nest's `Controller` decorator. Requires `@nestjs/common` 12.6.1 or later in the v12 series for decorators that return a replacement class. `MastraController` is now abstract. Register the HTTP endpoints through `MastraServerModule.forRoot()` or `forRootAsync()`.

Use `MetricsModuleExtrasOptions` for the metrics controller path and decorators. `MetricsEndpointOptions` is a deprecated alias.
