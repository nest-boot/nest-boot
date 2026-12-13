---
name: nest-boot-queue
description: Define typed BullMQ jobs, inject job providers for single and bulk submissions, and run queue workers in Nest Boot v8.
---

# Nest Boot v8 Queues

Use queue and job providers to submit validated work to Redis and process it with BullMQ.

## Core Rules

1. **Import `QueueModule` in every module declaring a `BaseQueue` or `QueueManager`.**
   Configure root options at most once via `QueueModule` or `QueueModule.forRoot(options)` / `forRootAsync(options)` (reads `REDIS_URL` and `QUEUE_PREFIX` by default and mounts `queue.<name>` health checks unless `healthCheck: false`). Import static `QueueModule` in each feature module whose `providers` declare a `@Queue()` subclass (`BaseQueue` injects transient `QUEUE_OPTIONS_BINDER` via `INQUIRER`).

2. **Declare each BaseJob provider in `jobs/<name>.job.ts`.** Bind the queue with `@Job(QueueClass, name?)`, declare `dataSchema`, and optionally declare `resultSchema`. Pass BullMQ job options directly to the constructor, for example `super({ attempts: 3 })`. Explicit queue and job names must be kebab-case string literals. Inject the job to enqueue validated data.

3. **Bind a singleton processor to each consumed job.** Use `@Processor(SendEmailJob)` on `SendEmailProcessor` with `process(job: JobExecution<typeof SendEmailJob>)`. Set Worker options directly on the queue, for example `super({ concurrency: 5 })`. Each execution receives its own request context.

4. **Start workers explicitly via `nb queue start` (space-separated).**
   Booting the HTTP server starts `QueueEvents` listeners but does **not** start BullMQ workers. Consume jobs in a dedicated worker process via `src/cli.ts` (`CommandFactory.run(AppModule)`):

   ```bash
   pnpm exec nb queue start
   pnpm exec nb queue start --queue email --queue file
   ```

5. **Re-establish tenant and actor authority per job.**
   Each job runs inside its own `"queue"` `RequestContext` (`JOB_REF` bound), isolated from the originating HTTP request's `User`, `Workspace`, and `AuthAbility`. Pass explicit verified IDs in `job.data` and scope RLS/authorization deliberately before mutating data.

## References

- [Installation, Module Wiring & Worker Processes](references/install.md) — `QueueModule`, `REDIS_URL` / `QUEUE_PREFIX`, and `nb queue start` topologies.
- [Typed queues and jobs](references/usage.md) — Executable examples for job definitions, job submissions, typed processors, and `z.input` validation boundaries.

For database-backed progress and scoped GraphQL queries, use the `nest-boot-job-history` skill.
