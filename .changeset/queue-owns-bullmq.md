---
"@nest-boot/queue": minor
"@nest-boot/file": patch
"@nest-boot/schedule": patch
"@nest-boot/job-history": patch
---

Install BullMQ through `@nest-boot/queue`. Queue now exports `UnrecoverableError` and the `JobProgress`, `JobState` and `JobSchedulerTemplateOptions` types used by file, schedule and job history. Applications can remove their direct BullMQ dependency if they do not import it themselves.
