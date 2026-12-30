---
name: nest-boot-queue
description: Define typed BullMQ jobs, inject job providers for single and bulk submissions, and run queue workers in Nest Boot v8.
---

# Nest Boot queues

## Submit and consume work

- Define the payload schema and retry policy on the job. Submit through `job.add` or `job.addBulk` on the injected job provider. Set worker concurrency on its queue. In the feature module, register the queue, jobs and one singleton `@Processor(JobClass)` per consumed job as providers. Keep execution state local to `process`.
- HTTP startup registers event listeners. Jobs wait until a worker runs `pnpm exec nb queue start`. To consume selected queues, use `pnpm exec nb queue start --queue email --queue file`. Check that producers and consumers share `REDIS_URL` and `QUEUE_PREFIX`.
- Each attempt gets a fresh `queue` request context. The processor receives a `JobContext<typeof MyJob>` with parsed Zod output in `job.payload` and verified metadata in `job.headers`. Redis stores the original input in `job.data.payload` and the submission metadata in `job.data.headers`. Read cancellation from `job.signal` and report progress with `job.updateProgress()`. Language and timezone travel automatically. To run as an authenticated submitter, decorate the `BaseJob` subclass with `@RunAsSubmitter()` from `@nest-boot/auth/queue` and import `AuthModule`. Authorize submission in the service. Queue transports `Record<string, string>` headers. Auth selects the `auth-` headers and captures only verified identity and credential IDs. User and admin jobs need no workspace. Include workspace scope only when Auth resolves it. Custom providers implement `select(headers)` to identify their own fields. Auth middleware revalidates the original credential and restores [database scope](../nest-boot-row-level-security/SKILL.md) and restricted abilities. Keep service checks. Plain jobs receive no actor identity. Restrict queue write access to trusted producers.

## Recurring work

For a fixed payload on a business queue, use `job.schedule(id, options, payload)` on a plain job. Reusing the ID updates that queue’s schedule. Each execution has its own job ID. Queue owns the mapping from `JobScheduleOptions` to the underlying scheduler. For a decorated method that computes fresh input on each tick, use [Schedule](../nest-boot-schedule/SKILL.md). Jobs marked `@RunAsSubmitter()` cannot be scheduled.

## References

- [Installation, Module Wiring & Worker Processes](references/install.md)
- [Typed queues and jobs](references/usage.md)
- [Persist progress and query job history](../nest-boot-job-history/SKILL.md)
