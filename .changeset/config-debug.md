---
"@nest-boot/config": minor
---

Expose `isProduction`, `isDevelopment`, `isTesting` and `isDebug` on the injected service and on `ConfigService`. Empty or unset `NODE_ENV` counts as development. Only `NODE_ENV=testing` enables `isTesting`. Use `DEBUG=true` or `DEBUG=false` to override debug mode in any environment. Other values and an unset `DEBUG` default to `!isProduction`.
