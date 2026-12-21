---
name: nest-boot-schedule
description: Register and run distributed cron and interval tasks with @nest-boot/schedule in Nest Boot v8. Use for recurring application work, schedule worker configuration, or diagnosing schedules that register but never fire.
---

# Distributed schedules in Nest Boot

Configure `QueueModule.forRoot()` and `ScheduleModule.forRoot()`. Register the injectable scheduler as a feature provider. The registry derives the Redis schedule ID from class and method names and removes stale schedules at startup. Consider that identity when renaming handlers.

- For a calendar task, use `@Cron("0 9 * * *", { timezone: "UTC" })` for daily 09:00 UTC. For elapsed intervals, use `@Interval(60_000)` for every minute.
- Call the domain service directly or inject the existing business job and await its `add(...)`. Decorator retries apply to the scheduled invocation. Job retries apply separately to the enqueued work. Set schedule worker concurrency on `ScheduleModule`.
- HTTP startup registers schedules. Run `pnpm exec nb queue start --queue schedule` to consume ticks. If the task enqueues email, also consume `email` using `--queue schedule --queue email` or a separate worker. Match Redis connection and prefix across processes. `SCHEDULE_QUEUE_PREFIX` overrides `QUEUE_PREFIX` for ticks.

With [`nestBoot()`](../nest-boot-module-design/references/v8-usage.md), build `src/cli.ts` via `pnpm build` and start the production worker with `NODE_ENV=production node dist/cli.js queue start --queue schedule`.

See [job history](../nest-boot-job-history/SKILL.md) for persisted progress of the business job.
