---
"@nest-boot/request-context": minor
"@nest-boot/auth": patch
---

Add instance and static `RequestContext.getOrThrow()`, `RequestContext.delete()`, and `RequestContext.reset()` methods, disallow `undefined` values in `set()` and `getOrSet()` (use `delete()` instead to shadow parent contexts and dependency resolvers), and migrate `@nest-boot/auth` identity clearing from `RequestContext.set(..., null)` to `RequestContext.delete(...)`.
