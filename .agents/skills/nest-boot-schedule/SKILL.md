---
name: nest-boot-schedule
description: Register and run distributed cron and interval tasks with @nest-boot/schedule in Nest Boot v8. Use for recurring application work, schedule worker configuration, or diagnosing schedules that register but never fire.
---

# Distributed schedules in Nest Boot v8

Register `QueueModule.forRoot()` and `ScheduleModule.forRoot()` in the root module. Set `REDIS_URL` for both the application and the worker. Put recurring tasks in `src/app/<domain>/schedulers/<stem>.scheduler.ts` and register the injectable scheduler in the feature module’s `providers`.

Use `@Cron(pattern, options?)` for a calendar schedule (UTC by default) and `@Interval(milliseconds, options?)` for a fixed interval. The registry discovers decorated methods at bootstrap and uses the class and method names as the Redis scheduler ID. Renaming either changes that ID. It removes stale schedule definitions on startup.

A scheduler can call its domain service directly. To enqueue work on a separate business queue, inject its registered job provider:

```ts
import { Cron } from "@nest-boot/schedule";
import { Injectable } from "@nestjs/common";

import { SendEmailJob } from "../jobs/send-email.job.js";

@Injectable()
export class DailyEmailScheduler {
  constructor(private readonly sendEmailJob: SendEmailJob) {}

  @Cron("0 9 * * *", { timezone: "UTC" })
  async sendDigest(): Promise<void> {
    await this.sendEmailJob.add({ to: "team@example.com" });
  }
}
```

Starting the HTTP process registers the schedule. Run `pnpm exec nb queue start --queue schedule` to consume its ticks. The example also needs an email consumer, so use `pnpm exec nb queue start --queue schedule --queue email` or run the two workers separately with the same Redis connection and prefix. `SCHEDULE_QUEUE_PREFIX` overrides `QUEUE_PREFIX` for the schedule queue.

`ScheduleModule.forRoot({ concurrency })` sets the schedule worker's concurrency. Configure supported template options such as `attempts` or `backoff` on the decorator for the scheduled invocation. BullMQ derives tick timing and IDs from the repeat schedule. An ordinary job’s `delay` or `jobId` does not change the scheduled time or ID. Job options passed to `sendEmailJob.add` apply to the separate email job.

For persisted progress of a business job submitted by a scheduler, use `nest-boot-job-history`.
