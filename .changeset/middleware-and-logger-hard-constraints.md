---
"@nest-boot/middleware": patch
"@nest-boot/logger": patch
---

Throw a fail-fast error when `MiddlewareManager` or `MiddlewareConfigurator` methods are invoked after NestJS has finalized HTTP middleware via `configure()`, and tighten `Logger` TypeScript call overloads (plus `{ err }` serialization when an `Error` instance is passed to non-error log levels) to reject reversed Pino `(bindings, message)` calls at compile time.
