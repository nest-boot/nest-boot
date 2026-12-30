---
"@nest-boot/job-history": patch
---

Use the job retained in Redis for immediate history registration when BullMQ deduplicates submissions. Once Redis removes the job, registration requires an existing matching history record.
