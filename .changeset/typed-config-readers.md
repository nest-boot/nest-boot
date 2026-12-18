---
"@nest-boot/config": minor
---

Read finite numbers and booleans through `getNumber`, `getBoolean`, `getNumberOrThrow` and `getBooleanOrThrow` on ConfigService or the injected instance. Numeric and boolean readers ignore surrounding whitespace. Boolean readers accept `true` and `false` in any letter case, plus `1` and `0`. Missing or invalid settings use the supplied fallback. Without a fallback the optional methods return `undefined` and the required methods throw a `TypeError`.
