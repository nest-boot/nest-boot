---
"@nest-boot/config": minor
"@nest-boot/auth": patch
"@nest-boot/crypt": patch
"@nest-boot/database": patch
"@nest-boot/file": patch
"@nest-boot/graphql": patch
"@nest-boot/hash": patch
"@nest-boot/jwt": patch
"@nest-boot/logger": patch
"@nest-boot/mailer": patch
"@nest-boot/mastra": patch
"@nest-boot/queue": patch
"@nest-boot/redis": patch
"@nest-boot/schedule": patch
---

**Breaking change in v8.** Calls such as `get<string>("APP_URL")` now fail to compile. Remove the type argument when reading environment variables. `ConfigService.get(key)` returns `string | undefined` and `ConfigService.getOrThrow(key)` returns `string`. Convert values such as ports in the caller. Pass defaults as strings, for example `Number(ConfigService.get("PORT", "4000"))`.
