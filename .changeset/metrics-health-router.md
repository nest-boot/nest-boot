---
"@nest-boot/metrics": minor
"@nest-boot/health-check": minor
"@nest-boot/redis": minor
"@nest-boot/database": minor
"@nest-boot/queue": minor
---

Mount metrics and health HTTP endpoints with `forRoot()` or `forRootAsync()`. Configure their paths and class decorators at registration time. Bare imports provide services and registries without mounting routes.

Applications that register the exported controllers directly must supply their module route prefix. The controllers now handle GET at the module root.
