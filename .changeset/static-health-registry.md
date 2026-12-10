---
"@nest-boot/database": patch
"@nest-boot/queue": patch
"@nest-boot/redis": patch
---

Register infrastructure health indicators through the shared health registry. Synchronous and asynchronous module options still support `healthCheck: false`. Call `HealthCheckModule.forRoot()` to expose the HTTP endpoint.
