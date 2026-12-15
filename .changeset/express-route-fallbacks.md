---
"@nest-boot/middleware": minor
"@nest-boot/request-context": minor
"@nest-boot/i18n": minor
---

**Breaking change in v8.** Register middleware instances or functions with `use(handler, { include, exclude, dependencies })`. Use `useFallback(handler)` for Express handlers that run after application routes and before Nest's default 404. Upgrade the middleware, request context, i18n and auth packages together.

Replace `apply().forRoutes()` with `use()`. Paths are absolute, including any desired API prefix or URI version. Strings match subtrees. Use `{ path, method }` for an exact route. Replace controller selectors with paths, global exclusions with per-handler `exclude` lists, and ordering hints with explicit prerequisites on the dependent registration. Request context and i18n now cover requests outside the Nest global prefix.
