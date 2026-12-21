---
name: nest-boot-queue
description: Define typed BullMQ jobs, inject job providers for single and bulk submissions, and run queue workers in Nest Boot v8.
---

# Nest Boot queues

## Submit and consume work

- Define the payload schema and retry policy on the job. Submit through `job.add` or `job.addBulk` on the injected job provider. Set worker concurrency on its queue. In the feature module, register the queue, jobs and one singleton `@Processor(JobClass)` per consumed job as providers. Keep execution state local to `process`.
- HTTP startup registers event listeners. Jobs wait until a worker runs `pnpm exec nb queue start`. To consume selected queues, use `pnpm exec nb queue start --queue email --queue file`. Check that producers and consumers share `REDIS_URL` and `QUEUE_PREFIX`.
- Each execution gets a fresh `queue` request context with `JOB_REF`. Pass verified actor and tenant IDs in the payload. Establish [database scope](../nest-boot-row-level-security/SKILL.md) and recheck authorization before writing. The original HTTP identity and ability do not travel with the job.

## References

- [Installation, Module Wiring & Worker Processes](references/install.md)
- [Typed queues and jobs](references/usage.md)
- [Persist progress and query job history](../nest-boot-job-history/SKILL.md)
