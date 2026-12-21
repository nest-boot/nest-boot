---
"@nest-boot/middleware": minor
"@nest-boot/request-context": minor
"@nest-boot/auth": patch
"@nest-boot/i18n": patch
---

Both middleware managers now accept `before` and `after` ordering hints.

HTTP hints apply to all instances of a class. Request-context hints refer to middleware names. Missing targets are ignored, so register any required middleware explicitly. Cycles still throw. When multiple handlers are ready, the earliest registration runs first.
