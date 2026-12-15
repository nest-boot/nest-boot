---
"@nest-boot/middleware": minor
---

Add `MiddlewareManager.applyFallback()` for Express handlers that run after application routes and before Nest's default 404 handler.

Accept a `DeferredMiddlewarePath` in `forRoutes()`, `exclude()` and `globalExclude()`. The manager resolves each shared path once after the application sets its global prefix.
