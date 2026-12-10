---
"@nest-boot/command": minor
---

`CommandFactory.run` now loads `CommandModule` automatically. Remove its import from the shared application module to keep the command registry out of HTTP startup.
