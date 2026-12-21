---
"@nest-boot/middleware": minor
"@nest-boot/request-context": minor
"@nest-boot/auth": patch
"@nest-boot/i18n": patch
---

**Breaking change in v8.** Upgrade these packages together. Both middleware managers now accept `before` and `after` ordering hints. Replace HTTP `{ dependencies: [A] }` with `{ after: [A] }` and request-context `use(name, handler, ["database"])` with `use(name, handler, { after: ["database"] })`.

HTTP hints apply to all instances of a class. Request-context hints refer to middleware names. Missing targets are ignored, so register any required middleware explicitly. Cycles still throw. When multiple handlers are ready, the earliest registration runs first.
