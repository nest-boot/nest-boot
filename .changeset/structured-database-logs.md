---
"@nest-boot/database": minor
---

Database logs use NestJS Logger with the `Database` context. Filter on `context` and `msg`. MikroORM log categories stay internal. `DatabaseModuleOptions.debug` now accepts only a boolean and defaults to `configService.isDebug`. Replace namespace arrays with `true` to include ordinary queries and an entity discovery summary (`entityCount` and `entities`) or `false` to log only slow queries. Passing `undefined` for `debug` or `slowQueryThreshold` preserves the defaults. The built-in logger keeps SQL, binding values and execution statistics in separate fields. Queries taking at least `slowQueryThreshold` (500 ms by default) emit a separate warning, or an error on failure. Slow query logs include available `params` even with debugging disabled. Redact sensitive values at the logging destination.
