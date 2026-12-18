---
"@nest-boot/config": minor
---

Expose `isProduction`, `isDevelopment`, `isTesting` and `isDebug` on the injected service and on `ConfigService`. Empty or unset `NODE_ENV` counts as development. Only `NODE_ENV=testing` enables `isTesting`. The debug flag reads `getBoolean("DEBUG", false)`, so `DEBUG=true`, `DEBUG=TRUE` and `DEBUG=1` all enable it.
