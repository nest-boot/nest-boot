---
name: nest-boot-queue
description: Implement background jobs, distributed cron/interval schedulers, and optional persisted job history with @nest-boot/queue, @nest-boot/job-history, and @nest-boot/schedule (BullMQ 6 + Redis + Zod 4). Use when declaring @Queue() and @Job() providers with Zod schemas, writing @Processor(JobClass) handlers, decorating @Cron/@Interval/@Schedule schedulers, running nb queue start workers, or registering job classes for scoped history queries in GraphQL.
---

# Nest Boot v8 Queues, Schedulers & Job History

Build type-safe Redis background execution on `@nest-boot/queue` (`^8.4.0`, BullMQ `^6.3.12`), distributed cron/interval scheduling on `@nest-boot/schedule` (`^8.2.0`), and optional database job history on `@nest-boot/job-history` (`^8.2.0`).

## Core Rules

1. **Separate Redis execution from optional database job history.**
   - `@nest-boot/queue` handles Redis queueing, Zod contract validation, `QueueEvents`, and BullMQ workers—it has zero database or GraphQL dependency.
   - `@nest-boot/schedule` registers distributed BullMQ Job Schedulers (`@Cron`, `@Interval`, `@Schedule`) on the internal `schedule` queue (`ScheduleQueue` / `RunScheduleProcessor`) and automatically removes stale scheduler IDs removed from code.
   - `@nest-boot/job-history` is optional: call `JobHistoryModule.forRoot({ decorators? })` (or `forRootAsync({ decorators?, ... })`, with `decorators` as a synchronous top-level option) in `AppModule` to listen to `QueueEvents`, sync monotonic snapshots into a UUIDv7 `JobEntity` (`job` table, auto-registered via `DatabaseModule.forFeature`), prune rows older than 30 days daily, and mount `JobResolver` for job classes enabled by `JobHistoryModule.forFeature([JobClass])`.

2. **Import `QueueModule` in every module declaring a `BaseQueue` or `QueueManager`.**
   Configure root options at most once via `QueueModule` or `QueueModule.forRoot(options)` / `forRootAsync(options)` (reads `REDIS_URL` and `QUEUE_PREFIX` by default and mounts `queue.<name>` health checks unless `healthCheck: false`). Import static `QueueModule` in each feature module whose `providers` declare a `@Queue()` subclass (`BaseQueue` injects transient `QUEUE_OPTIONS_BINDER` via `INQUIRER`).

3. **Declare each BaseJob provider in `jobs/<name>.job.ts`.** Bind the queue with `@Job(QueueClass, name?)`, declare `dataSchema`, and optionally declare `resultSchema`. Pass BullMQ job options directly to the constructor, for example `super({ attempts: 3 })`. Explicit queue and job names must be kebab-case string literals. Inject the job to enqueue validated data.

4. **Bind a singleton processor to each consumed job.** Use `@Processor(SendEmailJob)` on `SendEmailProcessor` with `process(job: JobExecution<typeof SendEmailJob>)`. Set Worker options directly on the queue, for example `super({ concurrency: 5 })`. Each execution receives its own request context.

5. **Start workers explicitly via `nb queue start` (space-separated).**
   Booting the HTTP server starts `QueueEvents` listeners but does **not** start BullMQ workers. Consume jobs in a dedicated worker process via `src/cli.ts` (`CommandFactory.run(AppModule)`):

   ```bash
   pnpm exec nb queue start
   pnpm exec nb queue start --queue email --queue file --queue schedule
   ```

6. **Re-establish tenant and actor authority per job.**
   Each job runs inside its own `"queue"` `RequestContext` (`JOB_REF` bound), isolated from the originating HTTP request's `User`, `Workspace`, and `AuthAbility`. Pass explicit verified IDs in `job.data` and scope RLS/authorization deliberately before mutating data.

## References

- [Installation, Module Wiring & Worker Processes](references/install.md) — `QueueModule`, `ScheduleModule`, `REDIS_URL` / `QUEUE_PREFIX`, and `nb queue start` topologies.
- [Typed queues, jobs & `@Cron` Schedulers](references/usage.md) — Executable examples for job definitions, typed processors, `z.input` validation boundaries, and distributed `@Cron` / `@Interval` schedulers.
- [Optional Persisted Job History (`@nest-boot/job-history`)](references/job-history.md) — `JobHistoryModule`, `JobHistoryModule.forFeature()`, auto-registered `JobEntity`, `userId`/`workspaceId`/system visibility rules, and `job` queue workers.
