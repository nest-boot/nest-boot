---
"@nest-boot/auth": patch
"@nest-boot/jwt": patch
---

Remove locked system accounts, platform workspaces and authorized sessions through MikroORM's Unit of Work. Persist new JWT signing keys in an isolated identity map that shares the caller's transaction.
