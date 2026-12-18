---
"@nest-boot/logger": patch
---

Use `ConfigService.isProduction` for access logging. Requests with `x-logging: false` can skip automatic logging only outside production, regardless of the debug setting.
