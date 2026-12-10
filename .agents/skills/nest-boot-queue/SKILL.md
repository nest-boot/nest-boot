---
name: nest-boot-queue
description: Implement background jobs, distributed cron/interval schedulers, and optional persisted job history with @nest-boot/queue, @nest-boot/queue-api, and @nest-boot/schedule (BullMQ 6 + Redis + Zod 4). Use when declaring @Queue() BaseQueue classes with Zod jobSchemas, writing @Processor(QueueClass) BaseProcessor named handlers, decorating @Cron/@Interval/@Schedule schedulers, running nb queue start workers, or exposing @QueueVisible() job status queries in GraphQL.
---

# Nest Boot v8 Queues, Schedulers & Job History

Build type-safe Redis background execution on `@nest-boot/queue` (`^8.4.0`, BullMQ `^6.3.12`), distributed cron/interval scheduling on `@nest-boot/schedule` (`^8.2.0`), and optional database job history on `@nest-boot/queue-api` (`^8.2.0`).

## Core Rules

1. **Separate Redis execution from optional database job history.**
   - `@nest-boot/queue` handles Redis queueing, Zod contract validation, `QueueEvents`, and BullMQ workers—it has zero database or GraphQL dependency.
   - `@nest-boot/schedule` registers distributed BullMQ Job Schedulers (`@Cron`, `@Interval`, `@Schedule`) on the internal `schedule` queue (`ScheduleQueue` / `ScheduleProcessor`) and automatically removes stale scheduler IDs removed from code.
   - `@nest-boot/queue-api` is optional: call `QueueApiModule.forRoot({ decorators? })` (or `forRootAsync({ decorators?, ... })`, with `decorators` as a synchronous top-level option) in `AppModule` to listen to `QueueEvents`, sync monotonic snapshots into a UUIDv7 `JobEntity` (`job` table, auto-registered via `DatabaseModule.forFeature`), prune rows older than 30 days daily, and mount `JobResolver` for `@QueueVisible()` queues.

2. **Import `QueueModule` in every module declaring a `BaseQueue` or `QueueManager`.**
   Configure root options at most once via `QueueModule` or `QueueModule.forRoot(options)` / `forRootAsync(options)` (reads `REDIS_URL` and `QUEUE_PREFIX` by default and registers `queue.<name>` health indicators with `HealthCheckRegistry` unless `healthCheck: false`). Import static `QueueModule` in each feature module whose `providers` declare a `@Queue()` subclass (`BaseQueue` injects transient `QUEUE_OPTIONS_BINDER` via `INQUIRER`).

3. **Keep `jobSchemas` as an un-widened Zod literal (`z.input` validation-only semantics).**
   - Declare `readonly jobSchemas = { "send-email": { data: z.object({ ... }), result: z.object({ ... }) } }` on `BaseQueue` subclasses without widening to `: JobSchemas` or adding `as const`.
   - Every entry requires `data: z.object(...)` (or `z.strictObject(...)`); omit `result` when the handler returns `Promise<void>`.
   - Async Zod validation runs on `add`, `addBulk` (validating the entire batch before enqueueing), scheduler templates, worker consumption, and handler completion, **discarding parsed outputs**: Zod defaults, `coerce`, `transform`, and key stripping do **not** mutate `job.data` or `returnValue` (types infer `z.input`). Native `job.updateData()` bypasses producer wrapper validation and is re-validated on the next consumption attempt.

4. **One named handler per job on a matching `*Processor` Entry class.**
   - `@Processor(EmailQueue) export class EmailProcessor extends BaseProcessor` must follow the `nest-boot/queue-processor-name` rule (`${QueueNameWithoutSuffix}Processor`) and live in `processors/<stem>.processor.ts`.
   - Job `"send-email"` dispatches to `async processSendEmail(job: Job<EmailQueue, "send-email">, token?: string, signal?: AbortSignal)`. Colliding names (for example `"send-email"` and `"sendEmail"`) fail at compile time and runtime; unknown job names fail immediately with BullMQ `UnrecoverableError`.
   - Both `BaseQueue` and `BaseProcessor` must be singleton providers. In `@nest-boot/eslint/app`, processors and schedulers are **Entry** classes: delegate database work to domain Services instead of injecting `*Repository` or `EntityManager` directly.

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
- [Typed `BaseQueue`, `BaseProcessor` & `@Cron` Schedulers](references/usage.md) — Executable examples for `jobSchemas`, named handlers, `z.input` validation boundaries, and distributed `@Cron` / `@Interval` schedulers.
- [Optional Persisted Job History (`@nest-boot/queue-api`)](references/job-history.md) — `QueueApiModule`, `@QueueVisible()`, auto-registered `JobEntity`, `userId`/`workspaceId`/system visibility rules, and `job` queue workers.
