---
"@nest-boot/auth": patch
---

Reject trailing hyphens in role names and in either segment of a permission at startup, matching the existing TypeScript constraints. Recheck only OAuth resources when Nest applies its global prefix after module configuration.
