---
"@nest-boot/job-history": patch
---

Register job visibility in a dedicated feature module so `JobHistoryModule.forFeature()` reuses the shared `JobHistoryModule` and its `JobService`.
