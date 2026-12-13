---
"@nest-boot/queue": minor
"@nest-boot/eslint": minor
"@nest-boot/schedule": patch
"@nest-boot/job-history": minor
"@nest-boot/file": patch
---

Declare typed jobs as Nest providers with `@Job(QueueClass)` and bind each processor to its job class. Queue providers expose management operations, and only jobs expose submission methods. The ESLint presets recognize queue and job providers when checking injected constructor parameter names. Queues share one Worker across job handlers. Set Worker options such as `concurrency` directly on `QueueOptions`. Producers and Workers use the same connection, prefix and repeat strategy. File imports, scheduled tasks and job history keep their existing Redis names.

Rename `@nest-boot/queue-api` to `@nest-boot/job-history`. Register queryable job classes with `JobHistoryModule.forFeature([JobClass])`. Scoped queries match both the queue and job name. Synchronization still covers all registered business queues. History detaches its event listeners during shutdown and drains outstanding submissions before stopping its worker.
