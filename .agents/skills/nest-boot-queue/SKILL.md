---
name: nest-boot-queue
description: Define typed BullMQ jobs, inject job providers for single and bulk submissions, and run queue workers in Nest Boot v8.
---

# Nest Boot queues

## Submit and consume work

- Define the payload schema and retry policy on the job. Submit through `job.add` or `job.addBulk` on the injected job provider. Set worker concurrency on its queue. In the feature module, register the queue, jobs and one singleton `@Processor(JobClass)` per consumed job as providers. Keep execution state local to `process`.
- HTTP startup registers event listeners. Jobs wait until a worker runs `pnpm exec nb queue start`. To consume selected queues, use `pnpm exec nb queue start --queue email --queue file`. Check that producers and consumers share `REDIS_URL` and `QUEUE_PREFIX`.
- Each execution gets a fresh `queue` request context with `JOB_REF`. Language and timezone travel automatically. For workspace operations extend `BaseAuthJob<JobPermission>`, inject `JobAuthService` as `jobAuthService`, and declare the minimal `permissions(data)`. Keep actor IDs and `__REQUEST_CONTEXT__` out of business schemas. Auth middleware restores [database scope](../nest-boot-row-level-security/SKILL.md) and restricted abilities. Keep service checks. Plain jobs receive no actor identity. Restrict queue write access to trusted producers.

## References

- [Installation, Module Wiring & Worker Processes](references/install.md)
- [Typed queues and jobs](references/usage.md)
- [Persist progress and query job history](../nest-boot-job-history/SKILL.md)
