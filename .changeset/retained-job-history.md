---
"@nest-boot/job-history": minor
---

Pass a producer result to `JobService.getJob(job)` to read visible history immediately. If the snapshot is missing, the service verifies the job retained by BullMQ before saving it. History ID lookups remain database-only. Use `getJobOrThrow` with either input when a missing or inaccessible record should raise `NotFoundException`.
