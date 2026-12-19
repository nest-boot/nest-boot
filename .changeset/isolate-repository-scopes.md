---
"@nest-boot/database": patch
"@nest-boot/auth": patch
---

Isolate repository batches and managed entities across database scopes. Finish outstanding reads and writes before switching identities.
