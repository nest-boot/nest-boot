---
"@nest-boot/auth": patch
"@nest-boot/file": patch
"@nest-boot/job-history": patch
---

Merge job events and start file imports with one database statement each. Prevent stale queue failures from overwriting newer file imports and centralize conditional invitation updates and adapter deletes.
