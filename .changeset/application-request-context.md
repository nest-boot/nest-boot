---
"@nest-boot/request-context": minor
"@nest-boot/logger": patch
"@nest-boot/database": patch
"@nest-boot/temporary-directory": patch
"@nest-boot/queue": patch
---

Scope request-context middleware to each Nest application. Upgrade these packages together. Replace static `RequestContext.registerMiddleware(...)` calls with `use(...)` on the `RequestContextMiddlewareManager` exported by `RequestContextModule`.

Built-in entrypoints provide the application automatically. In standalone workers and tests, pass `moduleRef: app.get(ModuleRef)` to `RequestContext.run` to run application middleware. Detached roots retain the current application and start with fresh request data.
