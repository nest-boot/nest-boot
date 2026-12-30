---
"@nest-boot/queue": minor
"@nest-boot/file": patch
"@nest-boot/job-history": patch
"@nest-boot/schedule": patch
---

This v8 release changes the job format and processor API. Rename `dataSchema` to `payloadSchema` on each job and submit with `add(payload, opts)` or `addBulk([{ payload, opts }])`. BullMQ stores `{ payload, headers }` in `job.data` for single, bulk and scheduled jobs. Drain old jobs and refresh scheduler templates before running the new workers.

Replace `JobExecution<typeof MyJob>` in processors with `JobContext<typeof MyJob>`. The processor receives a single context instance with parsed Zod output in `job.payload`, submission metadata in `job.headers`, retry counts in `job.attemptsMade` and `job.maxAttempts`, cancellation in `job.signal` and progress reporting through `job.updateProgress()`. Use the queue for native management operations. Producer results and Redis retain the original input.

During processing, `JOB_REF` and `JobContext` resolve to the same instance. Before parsing, `JOB_REF` provides only the job ID, name and queue name.

Queue now provides `job.schedule(id, options, payload)` and `queue.getJobSchedulerIds()`. Schedule and Job History use these APIs for recurring jobs. Their existing decorators and cleanup intervals stay unchanged.
