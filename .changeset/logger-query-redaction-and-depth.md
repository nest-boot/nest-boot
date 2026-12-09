---
"@nest-boot/logger": minor
---

Upgrade `pino` to `^10.4.0` and `pino-http` to `^11.0.0`, strip query and hash segments from serialized `req.url` by default while expanding default `redact` paths to cover common sensitive headers and `req.query.*` parameters, and add a bounded `depth` option (default `5`, max `10`) to limit serialized JSON nesting depth.
